"""Check the packaged API across two JVM launches. Uses only a disposable H2 database."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from subprocess import Popen, STDOUT, TimeoutExpired
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import re


JAR = Path(__file__).resolve().parents[1] / "target" / "lapa-api.jar"


def call(base, path, body=None, expected=200, key=None, post=False):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if key is not None:
        headers["Idempotency-Key"] = key
    data = None if body is None else json.dumps(body).encode()
    req = Request(base + path, data, headers, method="POST" if post or body is not None else "GET")
    try:
        with urlopen(req, timeout=12) as response:
            status, raw = response.status, response.read()
    except HTTPError as error:
        status, raw = error.code, error.read()
    if expected is not None and status != expected:
        raise AssertionError(f"{path} returned {status}, expected {expected}: {raw.decode()}")
    return json.loads(raw) if expected is not None else status


@contextmanager
def server(folder):
    log = folder / "server.log"
    env = dict(os.environ, SPRING_PROFILES_ACTIVE="api", APP_SEED_DEMO="true", APP_BIND="127.0.0.1", PORT="0", DB_PATH="./db/test")
    with log.open("w") as output:
        process = Popen(["java", "-jar", str(JAR)], cwd=folder, env=env, stdout=output, stderr=STDOUT)
        try:
            deadline = monotonic() + 60
            while monotonic() < deadline and process.poll() is None:
                port = re.search(r"Tomcat started on port (\d+)", log.read_text(errors="replace"))
                if port:
                    base = "http://127.0.0.1:" + port.group(1)
                    try:
                        if call(base, "/api/health")["petCount"] > 0:
                            break
                    except URLError:
                        pass
                sleep(0.2)
            else:
                raise RuntimeError(log.read_text(errors="replace")[-4000:])
            yield base
        except Exception:
            print(log.read_text(errors="replace")[-3500:])
            raise
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=15)
                except TimeoutExpired:
                    process.kill()
                    process.wait()


def main():
    if not JAR.is_file():
        raise SystemExit("Сначала соберите backend командой ./mvnw clean package")
    with TemporaryDirectory(prefix="lapa-check-") as temp:
        root = Path(temp)
        with server(root) as api:
            report = call(api, "/api/stats")
            assert (report["totalCollected"], report["totalSpent"], report["balance"]) == (15, 5, 10)
            assert len(report["pets"]) == 1 and report["pets"][0]["name"] == "Марс"
            new_pet = {"name": "Боня", "species": "DOG", "ageMonths": 24, "shelter": "Друг",
                       "description": "Нужно обследование.", "targetAmount": 50}
            pet = call(api, "/api/pets", new_pet, 201)
            pet_id = pet["id"]
            path = "/api/pets/" + str(pet_id)
            assert call(api, path) == pet
            interest = call(api, path + "/interest", expected=201, key="visit", post=True)
            assert call(api, path + "/interest", key="visit", post=True) == interest
            first = {"petId": pet_id, "donorName": "Саша", "amount": 40}
            call(api, "/api/donations", first, 201, "first")
            assert call(api, "/api/pets?budget=9.99") == []
            matched = call(api, "/api/pets?budget=10")
            assert len(matched) == 1 and matched[0]["remainingAmount"] == 10
            assert matched[0]["interestCount"] == 1 and matched[0]["progressPercent"] == 80
            last = {"petId": pet_id, "anonymous": True, "donorName": "Не сохранять", "amount": 10}
            receipt = call(api, "/api/donations", last, 201, "last")
            assert receipt["donorName"] is None
            assert call(api, "/api/donations", last, 200, "last") == receipt
            assert call(api, path)["status"] == "COMPLETED"
            assert call(api, "/api/pets?budget=10") == []
            report = call(api, "/api/report")
            assert (report["totalCollected"], report["totalSpent"], report["balance"]) == (65, 5, 60)
            assert len(report["expenses"]) == 1 and report["completedCount"] == 1
            print("OK  Марс + Боня. Собрано 65 BYN, потрачено 5 BYN, остаток 60 BYN.", flush=True)
        with server(root) as api:
            assert call(api, "/api/stats") == report
            assert call(api, "/api/donations", last, 200, "last") == receipt
            assert len(call(api, "/api/donations?petId=" + str(pet_id))) == 2
            assert call(api, path)["interestCount"] == 1
            print("OK  Перезапуск JVM сохранил данные и защиту от повторов.", flush=True)

            race = call(api, "/api/pets", dict(new_pet, name="Лучик", targetAmount=10), 201)
            money = {"petId": race["id"], "amount": 10, "anonymous": True}
            with ThreadPoolExecutor(max_workers=6) as pool:
                codes = list(pool.map(lambda i: call(api, "/api/donations", money, None, f"race-{i}"), range(6)))
            assert sorted(codes) == [201, 409, 409, 409, 409, 409], codes
            expense = {"petId": race["id"], "amount": 7, "category": "FOOD", "title": "Корм"}
            with ThreadPoolExecutor(max_workers=4) as pool:
                codes = list(pool.map(lambda i: call(api, "/api/expenses", expense, None, f"food-{i}"), range(4)))
            assert sorted(codes) == [201, 409, 409, 409], codes
            state = call(api, "/api/pets/" + str(race["id"]))
            assert state["balance"] == 3 and state["status"] == "COMPLETED"
            print("OK  Из 6 параллельных взносов и 4 расходов приняты по одному. Баланс 3 BYN.", flush=True)


if __name__ == "__main__":
    main()
