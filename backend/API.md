# pet my pet · API для фронтенда

Адрес по умолчанию `http://localhost:8080`. [Swagger UI](http://localhost:8080/swagger-ui/index.html) и [OpenAPI JSON](http://localhost:8080/v3/api-docs) доступны после запуска. Передавайте `Content-Type: application/json`. Валюта BYN, суммы в рублях с точностью до двух знаков. Все взносы тестовые.

| Метод | Путь | Результат |
|---|---|---|
| GET | /api/health | Доступность приложения и БД |
| GET | /api/pets | Массив питомцев, новые сверху |
| GET | /api/pets/{id} | Полная карточка |
| POST | /api/pets | Новая карточка |
| POST | /api/pets/{id}/interest | Сохранённая отметка «Забрать в семью», без тела запроса |
| POST | /api/donations | Тестовый взнос |
| GET | /api/donations?petId=1 | История, без petId по всем питомцам |
| POST | /api/expenses | Расход по конкретному питомцу |
| GET | /api/expenses?petId=1 | Расходы, без petId по всем питомцам |
| GET | /api/stats | Сводка, разбивка по питомцам и список расходов |
| GET | /api/report | Тот же отчёт |

## Каталог

В `GET /api/pets` можно сочетать `q` (имя, описание, порода, приют), `species`, `city`, `status`, `budget` (BYN). Пример подбора `/api/pets?budget=10` вернёт открытые сборы, у которых остаток больше нуля и не превышает 10 BYN. На кнопке показывайте именно `remainingAmount`. Если список пуст, предложите частичный взнос через обычный каталог.

Для `POST /api/pets` обязательны все поля из примера.

```json
{
  "name": "Боня", "species": "DOG", "ageMonths": 24,
  "description": "Нужно обследование перед переездом в семью.",
  "shelter": "Друг", "targetAmount": 50.00
}
```

Вид животного — `CAT`, `DOG` или `OTHER`. Дополнительно можно указать `breed`, `gender` (`MALE`, `FEMALE`, `UNKNOWN`), `photoUrl` (HTTPS), `city`. Возраст в полных месяцах от нуля, цель строго положительная. Возвращается карточка с полями запроса и вычисленными данными. Пример после первого взноса

```json
{
  "id": 2, "name": "Боня", "species": "DOG", "ageMonths": 24,
  "description": "Нужно обследование перед переездом в семью.",
  "shelter": "Друг", "city": null, "breed": null, "gender": "UNKNOWN",
  "photoUrl": "/images/pet-placeholder.svg", "status": "ACTIVE",
  "targetAmount": 50.00, "collectedAmount": 40.00, "remainingAmount": 10.00,
  "progressPercent": 80.00, "spentAmount": 0.00, "balance": 40.00,
  "interestCount": 0, "createdAt": "2026-12-20T09:00:00Z"
}
```

Для относительной ссылки используйте `new URL(pet.photoUrl, apiOrigin).href`, где `apiOrigin` — адрес сервера. При ошибке загрузки внешнего фото показывайте `/images/pet-placeholder.svg` с сервера API. После достижения цели статус `COMPLETED`. Расход не открывает сбор заново. Кнопка «Забрать в семью» только регистрирует интерес. Она доступна и после закрытия сбора. Ответ содержит `id`, `petId`, `createdAt`.

## Взнос и расход

Тело `POST /api/donations` для выбранного питомца

```json
{"petId":2,"amount":10.00,"donorName":"Саша","anonymous":false,"comment":"Здоровья Боне!"}
```

Для анонимного взноса достаточно `{"petId":2,"amount":10,"anonymous":true}`. Имя анонимного донора не сохраняется. Комментарий публичный и необязательный. В ответ придут данные операции с `id` и `createdAt`. После успеха перечитайте `GET /api/pets`, открытую карточку и `GET /api/stats`. Нельзя перечислить больше, чем осталось собрать.

Пример `POST /api/expenses`

```json
{"petId":1,"amount":5.00,"title":"Корм для Марса","category":"FOOD"}
```

Категории `FOOD`, `MEDICINE`, `SHELTER`, `TRANSPORT`, `HYGIENE`, `OTHER`. Необязательны `description`, `receiptUrl` (HTTPS) и `spentAt` (ISO 8601 с часовым поясом, по умолчанию сейчас). Расход не может превышать баланс питомца.

## Отчёт и повторы

`GET /api/stats` возвращает `currency`, `totalCollected`, `totalSpent`, `balance`, `completedCount`, `pets` (массив полных карточек) и `expenses` (список расходов с назначением и датой).

Для взноса, расхода и отметки об интересе поддерживается необязательный заголовок `Idempotency-Key`. Подойдёт `crypto.randomUUID()`. Повторите тот же ключ для повтора одной операции. Новый осознанный взнос требует нового ключа. Для интереса можно хранить ключ по ID питомца в браузере. Пока отправка идёт, блокируйте кнопку.

Новая запись возвращает HTTP 201, повтор с тем же ключом и содержимым — 200. При 400 исправьте поля, 404 означает неизвестного питомца. При 409 обновите карточку и покажите сообщение. Пример ошибки

```json
{"code":"VALIDATION_ERROR","message":"Проверьте поля запроса.","fields":{"amount":"Сумма должна быть больше нуля."}}
```

Все данные в примерах вымышлены. Подставляйте ID из ответа сервера.
