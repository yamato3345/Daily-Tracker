# Rhythm

Щоденний трекер звичок з англомовним інтерфейсом. Створіть акаунт, виберіть день і додайте завдання або звичку. Запис відображається в плані вибраної дати. Щоб відмітити виконання, натисніть запис у списку цього дня.

## Локальний запуск

Потрібні .NET 10 SDK, Node.js 22.12+ або 24 і Docker Compose. Команди нижче виконуйте з кореня проєкту.

1. Запустіть PostgreSQL. Значення в `.env.example` призначене для локальної розробки. Якщо зміните пароль у `.env`, використайте той самий пароль у рядку підключення.

   ```sh
   test -f .env || cp .env.example .env
   docker compose up -d --wait db
   ```

2. Збережіть локальне підключення через .NET User Secrets та створіть схему в порожній базі.

   ```sh
   dotnet user-secrets set "ConnectionStrings:Tracker" "Host=localhost;Port=5433;Database=daily_tracker;Username=daily_tracker;Password=local-development-password" --project server
   dotnet run --project server -- --init-db
   ```

3. Запустіть клієнт і сервер однією командою.

   ```sh
   ./run-local.sh
   ```

Відкрийте [http://localhost:5080](http://localhost:5080). Скрипт встановить відсутні залежності React, збере сторінку, підготує схему бази та запустить ASP.NET Core, який обслуговує сторінку й API. Якщо PostgreSQL уже працює локально, використайте окрему порожню базу й налаштуйте її рядок підключення на кроці 2.

Під час розробки фронтенду можна окремо запустити `npm run dev --prefix client` з автоматичним оновленням сторінки на [http://localhost:5173](http://localhost:5173). Vite проксіює `/api` до ASP.NET Core на порту 5080.

## Підключення з pgAdmin

Відкрийте **Servers → Register → Server** і вкажіть у вкладці **Connection** хост `localhost`, порт `5433`, базу й користувача `daily_tracker`. Пароль візьміть із `POSTGRES_PASSWORD` у `.env`.

## Розгортання бекенду на Render

Створіть **Web Service** з **Language** `Docker` і **Root Directory** `server`. Dockerfile запускає API на порту `10000` і готує схему перед стартом.

У **Environment Variables** додайте такі параметри:

- `ConnectionStrings__Tracker` зі значенням `Host=INTERNAL_HOST;Port=5432;Database=DATABASE;Username=USERNAME;Password=PASSWORD;SSL Mode=Require`. Заповніть поля з **Internal connection details** бази Render Postgres у тому самому регіоні.
- `ASPNETCORE_FORWARDEDHEADERS_ENABLED` зі значенням `true`, щоб API розпізнавав HTTPS після проксі Render.

Для фронтенду на Vercel налаштуйте проксі з `/api/:path*` до `https://YOUR-SERVICE.onrender.com/api/:path*`. Клієнт використовує цей маршрут для сесій, реєстрації та завдань.

## Структура

- `server/Accounts` містить реєстрацію, вхід і вихід через ASP.NET Core Identity. Сесія зберігається в HttpOnly cookie. API перевіряє CSRF-токени для запитів, які змінюють дані, і обмежує частоту спроб входу та реєстрації.
- `server/Habits` містить операції зі звичками й відмітками. Кожен запит обмежено звичками поточного користувача. Складений ключ у PostgreSQL гарантує одну відмітку на звичку й дату.
- `server/Data` налаштовує EF Core, зв’язки й індекси. `--init-db` створює початкову схему через `EnsureCreatedAsync` у виділеній порожній базі та додає поле для разових завдань, якщо в наявній схемі його ще немає.
- `client/src` містить React-інтерфейс, клієнт API й календарні операції. Дати без часу передаються як `YYYY-MM-DD`, а «сьогодні» визначається за локальним календарем браузера.

Команда `npm run build --prefix client` збирає статичні файли в `server/wwwroot`. Після збірки їх обслуговує ASP.NET Core, а з профілем розробки застосунок доступний також на [http://localhost:5080](http://localhost:5080).
