# ApexPulse

Веб-портал для фанатов автоспорта. Расписание восьми серий (F1, WEC, MotoGP, WSBK, DTM, IMSA, IndyCar, GT World
Challenge Europe) в одном календаре и в часовом поясе пользователя, результаты и статистика F1, аналитика гонок по
данным OpenF1 и PDF-отчёты после каждого этапа.

## Роли

| Роль | Что доступно |
|---|---|
| Гость | Календарь, страницы этапов, поиск, тарифы |
| Free | Результаты и турнирная таблица F1, гонщики и команды, избранные серии (до 3) и гонщики, `.ics`-фид |
| Premium ($2.99 в месяц) | Аналитика гонок, Rivalry, PDF-отчёты, дашборд, тема в цветах команды, серии без лимита |

Оплата через monobank (эквайринг, тестовый режим), подписка продлевается каждый месяц.

## Стек

- **Бэкенд:** Python 3.13, Django 5.2, Django REST Framework, Simple JWT, PostgreSQL 17, Redis, Celery и
  django-celery-beat, WeasyPrint и matplotlib для PDF.
- **Фронтенд:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Chart.js.
- **Источники данных:** TheSportsDB (расписание), Jolpica (результаты F1), OpenF1 (круги, стинты, телеметрия).

## Запуск

Нужен Docker с Compose.

```bash
cp .env.example .env
docker compose up -d --build
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py createsuperuser
```

В `.env` обязательно заполнить `DJANGO_SECRET_KEY` и доступы к PostgreSQL. Для оплаты нужен тестовый
`MONOBANK_TOKEN`, для писем со сбросом пароля SMTP (`EMAIL_BACKEND`, `EMAIL_HOST`, `EMAIL_HOST_USER`,
`EMAIL_HOST_PASSWORD`). Без них сайт работает, письма выводятся в лог бэкенда.

Push-уведомлениям нужны ключи VAPID. Команда печатает новую пару, обе строки вставляются в `.env`, после чего
бэкенд и Celery перезапускаются:

```bash
docker compose exec backend python manage.py generate_vapid_keys
```

Уведомления работают только на прод-сборке по HTTPS, где регистрируется service worker. Напоминания за 15 минут до
сессий избранных серий отправляет Celery beat раз в минуту, тестовое уведомление отправляется из настроек.

| Сервис | Адрес |
|---|---|
| Сайт | http://localhost:5173 |
| API | http://localhost:8000/api/ (через фронт тоже `/api/`) |
| Админка | http://localhost:8000/admin/ |
| PostgreSQL | localhost:5433 |

## Прод-сборка

`docker-compose.prod.yml` запускается отдельно от dev и со своими томами. Бэкенд работает на gunicorn, фронт
собирается через `npm run build` и отдаётся nginx, он же проксирует `/api/` и `/admin/` и раздаёт статику Django.
База и Redis наружу не открыты, PDF-отчёты лежат в отдельном томе и отдаются только через API.

Настройки берутся из `.env.prod`. Его удобно сделать копией `.env` и поменять:

| Переменная | Значение |
|---|---|
| `DJANGO_SECRET_KEY` | новый ключ, не тот, что в dev |
| `DJANGO_DEBUG` | `False` |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` и домен, если есть |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | `http://localhost:8080` или адрес домена |
| `FRONTEND_URL`, `BACKEND_URL` | то же |
| `DJANGO_SECURE_COOKIES` | `True`, когда сайт открыт по HTTPS |
| `DRF_NUM_PROXIES` | `1` (nginx), с туннелем перед ним `2` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | ключи для пушей, после замены устройства надо подписать заново |

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```

Сайт откроется на http://localhost:8080, миграции и `collectstatic` выполняются при старте бэкенда. Celery beat в
проде по умолчанию выключен, чтобы dev и прод одновременно не обращались к источникам данных. Включается так:

```bash
docker compose -f docker-compose.prod.yml --profile beat up -d
```

Наружу сайт открывается через Cloudflare Tunnel. Туннель создаётся в Cloudflare Zero Trust (Networks → Tunnels) с
Public hostname на `http://web:80`, его токен записывается в `.env.prod` как `TUNNEL_TOKEN`. Для домена в `.env.prod`
`FRONTEND_URL`, `BACKEND_URL`, `CORS_ALLOWED_ORIGINS` и `CSRF_TRUSTED_ORIGINS` указывают на `https://домен`, а
`DJANGO_SECURE_COOKIES=True` и `DRF_NUM_PROXIES=2`. Туннель запускается отдельным профилем:

```bash
docker compose -f docker-compose.prod.yml --profile tunnel up -d
```

Данные можно перенести из dev, не обращаясь к источникам повторно:

```bash
docker compose exec db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/db'
docker compose cp db:/tmp/db ./apexpulse.dump
docker compose -f docker-compose.prod.yml cp ./apexpulse.dump db:/tmp/db
docker compose -f docker-compose.prod.yml exec db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c -O /tmp/db'
docker compose -f docker-compose.prod.yml cp backend/private/reports/. backend:/app/private/reports/
```

## Данные

Celery beat сам обновляет данные по расписанию: календарь каждой серии раз в сутки ночью, результаты и телеметрию
F1 каждое утро, отчёты и подписки раз в час. Задачи лежат в админке в разделе Periodic tasks, там же их можно
запустить вручную (Run selected tasks).

Прошлые сезоны F1 и этапы, которых нет ни в одном API, загружаются командами:

```bash
docker compose exec backend python manage.py import_f1_seasons 2024 2025
docker compose exec backend python manage.py import_f1_telemetry 2025
docker compose exec backend python manage.py import_events fixtures/manual/gtwc-endurance-2026.csv
docker compose exec backend python manage.py build_reports --season 2025
```

Команды обращаются к Jolpica и OpenF1, у которых есть лимиты запросов, поэтому сезоны лучше грузить по одному.
Телеметрия есть в OpenF1 только с 2023 года.

## Тесты

```bash
docker compose exec backend python manage.py test
docker compose exec frontend npm run test
```

Покрытие:

```bash
docker compose exec backend pip install -r requirements-dev.txt
docker compose exec backend coverage run manage.py test
docker compose exec backend coverage html
docker compose exec frontend npm run coverage
```

Отчёты появятся в `backend/htmlcov/` и `frontend/coverage/`.

Тесты фронта не ходят в сеть: ответы API подменяет MSW. Коллекция Postman своего API лежит в `docs/postman/`, её
можно прогнать через Newman при запущенном проекте:

```bash
npx -p newman newman run docs/postman/ApexPulse-own-API.postman_collection.json
```

Коллекция регистрирует тестового пользователя и в конце удаляет его, а также создаёт один тестовый счёт в monobank.

## Структура

```
backend/
  accounts/   пользователи, избранное, дашборд, .ics
  schedule/   серии, этапы, сессии, синхронизация расписания
  f1/         результаты, турнирная таблица, гонщики, команды, телеметрия
  analytics/  аналитика гонок и Rivalry
  reports/    PDF-отчёты
  billing/    тарифы, подписки, monobank
  notifications/  push-уведомления о сессиях
  config/     настройки, Celery, общие ошибки API
frontend/
  src/pages/       страницы
  src/components/  компоненты по разделам
  src/test/        MSW, тестовые данные, общий рендер
docs/postman/      коллекции Postman
tools/             вспомогательные скрипты
```
