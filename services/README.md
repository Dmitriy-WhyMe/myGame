# Rust services

[inbox-service: боевые отчёты](inbox-service/README.md) хранит отчёты завершённых боевых миссий.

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
