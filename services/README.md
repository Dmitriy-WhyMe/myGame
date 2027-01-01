# Rust services

[inbox-service: отчёты](inbox-service/README.md) хранит боевые и исследовательские отчёты раздельно.

Cargo Workspace игровых микросервисов. monster-service работает вместе с game-server: сервер игры отдаёт снимок регионов, а сервис возвращает публичные маркеры монстров для глобальной карты.

battle-service рассчитывает бой между двумя армиями. game-server передаёт ему составы, получает потери и сохраняет их в профилях игроков. Сервис слушает `127.0.0.1:8082` по умолчанию; адрес настраивается через `BATTLE_SERVICE_HOST` и `BATTLE_SERVICE_PORT`, а для game-server — через `BATTLE_SERVICE_URL`.

## Ручной запуск

Сначала запустите game-server на порту 8080. Затем откройте PowerShell в директории services:

    $env:GAME_SERVER_URL = "http://127.0.0.1:8080"
    $env:MONSTER_SERVICE_HOST = "127.0.0.1"
    $env:MONSTER_SERVICE_PORT = "8081"
    $env:RUST_LOG = "info"
    cargo run -p monster-service

В отдельном окне из `services` запустите `cargo run -p battle-service`.

Для обычной разработки можно использовать корневой start-dev.cmd: он запускает сервис, backend и frontend с нужной связкой адресов.

## research-service (планировщик исследователей)

Сервис слушает loopback 127.0.0.1:8084 и хранит очередь ближайших сроков обработки (по одному заданию на профиль), а не полные профили или состояние мира. Node определяет ближайшее событие для профиля, получает наступившие задания ограниченными пачками с временной арендой, сохраняет результат в игровом профиле и подтверждает обработку токеном; подтверждение может назначить новый срок. Результат исследования, погибшие, корпуса, лимиты миссий и открытия по-прежнему проверяются и сохраняются game-server; сообщения публикуются через inbox-service. Сама очередь устойчивa к перезапуску; при запуске/переподключении game-server сверяет очередь с сохранённым состоянием. Отдельная очередь снимает необходимость каждую секунду просматривать автоисследование у всех игроков, но не отменяет остальных игровых тиков и не переводит профили из JSON в СУБД.

Ручной запуск из services: `cargo run -p research-service`. Корневой start-dev.cmd запускает этот процесс автоматически. Ключ создаёт Node при необходимости; Rust читает его без вывода в журнал. Задания принимаются только с внутренним ключом и по loopback; игровой браузер не обращается к Rust напрямую.

| Переменная | По умолчанию |
| --- | --- |
| RESEARCH_SERVICE_PORT | 8084 |
| RESEARCH_SERVICE_URL (Node) | http://127.0.0.1:8084 |
| RESEARCH_STATE_FILE (Rust) | saves/research-jobs.json |
| RESEARCH_KEY_FILE (Rust/Node) | saves/research.key (в services; для ручной настройки передавайте абсолютный путь обоим процессам) |
| RESEARCH_SERVICE_KEY | необязательно, общий 64-символьный шестнадцатеричный ключ; не добавлять в Git |

Проверка доступности без ключа: `Invoke-RestMethod http://127.0.0.1:8084/health`. Без сервиса сроки остаются в игровом состоянии, обработка исследователей откладывается до восстановления связи (остальные системы игры не должны зависеть от доступности этой очереди).

Изолированный нагрузочный тест Rust: после сборки `cargo build -p research-service` выполнить из services `node scripts/research-scheduler-smoke.cjs`. При заблокированном рабочем бинарнике задайте RESEARCH_SMOKE_EXE на отдельно собранный exe. Тест создаёт 300 синтетических сроков и временный файл, не читает игровые профили, проверяет выборку наступивших заданий, токены, перезапуск и удаление подтверждённых задач. Это проверка очереди, а не измерение максимального числа игроков всей игры.

## Параметры monster-service

| Переменная | По умолчанию |
| --- | --- |
| MONSTER_SPAWN_INTERVAL_SECONDS | 60 |
| MONSTER_TARGET_FILL_PERCENTAGE | 20 |
| MONSTER_MAX_PER_REGION | 100 |
| MONSTER_MIN_LEVEL / MONSTER_MAX_LEVEL | 1 / 5 |
| MONSTER_RESPAWN_COOLDOWN_SECONDS | 60 |
| MONSTER_RESPAWN_QUEUE_TICK_SECONDS | 10 |
| MONSTER_RESPAWN_TASK_TIMEOUT_SECONDS | 3600 |
| MONSTER_MAX_RESPAWNS_PER_TICK | 10 |
| MONSTER_STATE_FILE | saves/monsters.json |

Rust-сервис не загружает .env автоматически. Значения задаются окружением процесса.

## Проверка API

    Invoke-RestMethod http://127.0.0.1:8081/health
    Invoke-RestMethod http://127.0.0.1:8081/status
    Invoke-RestMethod http://127.0.0.1:8081/monsters
    Invoke-RestMethod -Method Post http://127.0.0.1:8081/monsters/generate

Чтобы зарегистрировать смерть, вызовите POST /monsters/{id}/died. Повторный вызов для того же id вернёт 404.
