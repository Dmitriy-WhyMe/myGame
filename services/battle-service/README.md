# battle-service

Отдельный Rust-сервис для расчёта боя по правилам `battle.mjs`. По умолчанию слушает `127.0.0.1:8082`.

`POST /simulate` принимает JSON с массивами `a` и `b`. Каждый отряд содержит `type`, `count`, `hp`, `defense`, `attack` и необязательный `wound`. Дополнительно можно передать `maxRounds`, `factorA`, `factorB`, `towerA`, `towerB`. Ответ содержит выживших, победителя, раунды и потери. Сервис не меняет игровые данные: сохранение потерь выполняет `game-server`.

`GET /health` возвращает `ok`. Адрес меняется через `BATTLE_SERVICE_HOST` и `BATTLE_SERVICE_PORT`.
