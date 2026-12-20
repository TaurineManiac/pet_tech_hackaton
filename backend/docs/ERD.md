# pet my pet · ER-диаграмма

У каждого взноса, расхода и отметки есть ровно один питомец. У питомца может не быть связанных записей.

```mermaid
erDiagram
    accounts ||--o{ pet_requests : "подаёт"
    accounts |o..o{ pets : "автор"
    pet_requests |o..o| pets : "публикуется"
    accounts {
        BIGINT id PK
        VARCHAR login UK
        VARCHAR password_hash
    }
    pet_requests {
        BIGINT id PK
        BIGINT applicant_id FK
        VARCHAR payload "JSON"
        ENUM state
        BIGINT pet_id "после публикации"
        TIMESTAMP_TZ submitted_at
        TIMESTAMP_TZ reviewed_at
    }
    pets ||--o{ donations : "получает"
    pets ||--o{ expenses : "расходы"
    pets ||--o{ adoption_requests : "интерес"
    pets {
        BIGINT id PK
        BIGINT owner_id "автор публикации"
        VARCHAR name
        ENUM species
        INTEGER age_months
        ENUM gender
        VARCHAR breed "необязательно"
        VARCHAR description
        VARCHAR photo_url "необязательно"
        VARCHAR shelter
        VARCHAR city "необязательно"
        NUMERIC target_amount "12,2 BYN"
        TIMESTAMP_TZ created_at
    }
    donations {
        BIGINT id PK
        BIGINT pet_id FK
        NUMERIC amount "12,2 BYN"
        VARCHAR donor_name "необязательно"
        BOOLEAN is_anonymous
        VARCHAR donor_comment "необязательно"
        VARCHAR request_key "необязательно"
        TIMESTAMP_TZ created_at
    }
    expenses {
        BIGINT id PK
        BIGINT pet_id FK
        NUMERIC amount "12,2 BYN"
        VARCHAR title
        ENUM category
        VARCHAR description "необязательно"
        VARCHAR receipt_url "необязательно"
        TIMESTAMP_TZ spent_at
        VARCHAR request_key "необязательно"
        TIMESTAMP_TZ created_at
    }
    adoption_requests {
        BIGINT id PK
        BIGINT pet_id FK
        VARCHAR request_key "необязательно"
        TIMESTAMP_TZ created_at
    }
```

## Как читать связи

- Поля `pets.owner_id` и `pet_requests.pet_id` связаны логически. У демонстрационных питомцев автор отсутствует, у публикаций администратора его ID равен −1.
- `pets.id` — первичный ключ. Каждая из трёх зависимых таблиц хранит обязательный внешний ключ `pet_id`.
- В каждой зависимой таблице пара `(pet_id, request_key)` уникальна при заданном ключе. Повтор операции с тем же ключом не создаёт дубликат.
- `adoption_requests` фиксирует только интерес. Запись не означает, что питомец уже нашёл дом.
- Деньги хранятся в BYN с двумя знаками после запятой. У анонимного взноса `donor_name` всегда пустое.

## Что вычисляет сервер

- Собрано = сумма взносов. Осталось до цели = цель минус собрано.
- Баланс = собрано минус расходы. Расходы не открывают закрытый сбор.
- Статус `COMPLETED` выставляется в ответе, когда достигнута цель, иначе `ACTIVE`.
- Для Марса цель 30 BYN. При взносе 15 BYN и расходе 5 BYN баланс равен 10 BYN, а до цели остаётся 15 BYN.

[Диаграмма в PNG](erd.png) · [Формат HTTP-запросов](../API.md)
