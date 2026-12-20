"""Check the packaged API across two JVM launches. Uses only a disposable H2 database."""
import json
import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from subprocess import Popen, STDOUT, TimeoutExpired
from tempfile import TemporaryDirectory, gettempdir
from shutil import rmtree
from uuid import uuid4
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import re
from urllib.parse import quote


JAR = Path(__file__).resolve().parents[1] / "target" / "lapa-api.jar"


ADMIN = {"login": "admin", "password": uuid4().hex}
DONOR = {"login": "donor", "password": uuid4().hex}
OWNER = {"login": "owner", "password": uuid4().hex}
sessions = {}


def call(base, path, body=None, expected=200, key=None, post=False, actor=None):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if actor is None and body is not None:
        actor = {"/api/donations": "donor", "/api/pets": "admin", "/api/expenses": "admin"}.get(path)
    if actor:
        headers["Authorization"] = "Bearer " + sessions[actor]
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
    env = dict(os.environ, APP_ADMIN_PASSWORD=ADMIN["password"], APP_SEED_DEMO="true", APP_BIND="127.0.0.1", PORT="0", DB_PATH="./db/test")
    java = os.path.join(os.environ["JAVA_HOME"], "bin", "java") if os.getenv("JAVA_HOME") else "java"
    with log.open("w") as output:
        process = Popen([java, "-jar", str(JAR)], cwd=folder, env=env, stdout=output, stderr=STDOUT)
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
            sessions["admin"] = call(base, "/api/auth/login", ADMIN)["token"]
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


@contextmanager
def test_directory():
    if os.name != "nt":
        with TemporaryDirectory(prefix="lapa-check-") as folder:
            yield Path(folder)
        return
    # Inherit the Windows temp directory ACL. With Python 3.13's private
    # directory ACL, Java NIO can report a reopened H2 file as read-only.
    folder = Path(gettempdir()) / ("lapa-check-" + uuid4().hex)
    folder.mkdir()
    try:
        yield folder
    finally:
        rmtree(folder)


def main():
    if not __debug__:
        raise SystemExit("Run without -O to enable assertions")
    if not JAR.is_file():
        raise SystemExit("Сначала соберите backend командой ./mvnw clean package")
    with test_directory() as root:
        with server(root) as api:
            with urlopen(api + "/moderation.html", timeout=12) as page:
                assert "Заявки" in page.read().decode("utf-8")
            assert "session" in call(api, "/v3/api-docs")["components"]["securitySchemes"]
            preflight = Request(api + "/api/donations", method="OPTIONS", headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,idempotency-key,authorization",
            })
            with urlopen(preflight, timeout=12) as response:
                assert response.headers["Access-Control-Allow-Origin"] == "http://localhost:5173"
                assert "authorization" in response.headers["Access-Control-Allow-Headers"].lower()
                assert "idempotency-key" in response.headers["Access-Control-Allow-Headers"].lower()
            report = call(api, "/api/stats")
            assert (report["totalCollected"], report["totalSpent"], report["balance"]) == (15, 5, 10)
            assert len(report["pets"]) == 1 and report["pets"][0]["name"] == "Марс"
            new_pet = {"name": "Боня", "species": "DOG", "ageMonths": 24, "shelter": "Друг",
                       "description": "Нужно обследование.", "targetAmount": 50}
            sessions["owner"] = call(api, "/api/auth/register", OWNER, 201)["token"]
            sessions["donor"] = call(api, "/api/auth/register", DONOR, 201)["token"]
            req = call(api, "/api/pet-requests", new_pet, 201, actor="owner")
            assert len(call(api, "/api/pets")) == 1
            assert call(api, "/api/admin/pet-requests", actor="admin")[0]["applicant"] == "owner"
            approve = f"/api/admin/pet-requests/{req['id']}/approve"
            call(api, approve, expected=403, post=True, actor="owner")
            with ThreadPoolExecutor(max_workers=2) as pool:
                codes = list(pool.map(lambda _: call(api, approve, expected=None, post=True, actor="admin"), range(2)))
            assert sorted(codes) == [200, 409], codes
            pet = call(api, "/api/pets")[0]
            assert pet["name"] == "Боня"
            call(api, "/api/donations", {"petId": pet["id"], "amount": 1, "anonymous": True}, 403, actor="owner")
            pet_id = pet["id"]
            path = "/api/pets/" + str(pet_id)
            assert call(api, path) == pet
            interest = call(api, path + "/interest", expected=201, key="visit", post=True)
            assert call(api, path + "/interest", key="visit", post=True) == interest
            assert call(api, "/api/pets?species=DOG&q=bonya") == []
            assert call(api, "/api/pets?species=DOG&q=" + quote("боня"))[0]["id"] == pet_id
            call(api, "/api/pets/999999", expected=404)
            call(api, "/api/pets", dict(new_pet, ageMonths=-1), 400)
            call(api, "/api/pets", dict(new_pet, targetAmount=0), 400)
            first = {"petId": pet_id, "donorName": "Саша", "amount": 40}
            for invalid in [0, -1, 0.001]:
                call(api, "/api/donations", dict(first, amount=invalid), 400)
            call(api, "/api/donations", dict(first, amount=51), 409)
            call(api, "/api/donations", dict(first, donorName=" "), 400)
            with ThreadPoolExecutor(max_workers=8) as pool:
                codes = list(pool.map(lambda _: call(api, "/api/donations", first, None, "first"), range(8)))
            assert sorted(codes) == [200] * 7 + [201], codes
            call(api, "/api/donations", dict(first, amount=5), 409, "first")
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
            call(api, "/api/donations", last, 409, "another")
            assert all(d["donorName"] is None for d in call(api, "/api/donations") if d["anonymous"])
            report = call(api, "/api/report")
            assert (report["totalCollected"], report["totalSpent"], report["balance"]) == (65, 5, 60)
            assert len(report["expenses"]) == 1 and report["completedCount"] == 1
            sleep(1)
            print("OK  Марс + Боня. Собрано 65 BYN, потрачено 5 BYN, остаток 60 BYN.", flush=True)
        with server(root) as api:
            call(api, "/api/auth/me", expected=401, actor="owner")
            for credentials in (OWNER, DONOR):
                sessions[credentials["login"]] = call(api, "/api/auth/login", credentials)["token"]
            call(api, "/api/donations", last, 403, "last", actor="owner")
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
            assert state["progressPercent"] == 100 and state["remainingAmount"] == 0
            saved = call(api, "/api/expenses?petId=" + str(race["id"]))
            assert len(saved) == 1 and saved[0]["amount"] == 7
            assert state["balance"] == 3 and state["status"] == "COMPLETED"
            tail = dict(expense, amount=3, receiptUrl="https://example.org/receipt")
            call(api, "/api/expenses", dict(tail, amount=4), 409)
            result = call(api, "/api/expenses", tail, 201, "receipt")
            assert call(api, "/api/expenses", tail, 200, "receipt") == result
            call(api, "/api/expenses", dict(tail, amount=1), 409, "receipt")
            assert call(api, "/api/pets/" + str(race["id"]))["balance"] == 0
            assert call(api, "/api/report") == call(api, "/api/stats")
            print("OK  Из 6 параллельных взносов и 4 расходов приняты по одному. После последнего расхода баланс 0 BYN.", flush=True)


if __name__ == "__main__":
    main()
