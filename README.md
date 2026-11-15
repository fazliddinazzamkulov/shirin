# Shirin — туған күнге арналған онлайн құттықтау

Сервис: үлгіні таңдау → есім мен тілекті жазу → алдын ала көру → сілтемені жіберу.
Интерфейс қазақ тілінде, тек туған күн құттықтаулары. Тіркелу мен төлем жоқ.

## Құрылым

| Файл | Не істейді |
|---|---|
| `index.html` | Басты бет |
| `create.html` | Редактор: үлгі, есім, мәтін, алдын ала көру, бөлісу |
| `g.html` | Құттықтау беті: конверт ашылады (`/g/<id>`) |
| `privacy.html`, `terms.html` | Құжаттар |
| `assets/css/shirin.css` | Дизайн-жүйе: түстер, шрифттер, 8px аралық, түймелер |
| `assets/css/card.css`, `assets/js/templates.js` | 6 үлгі және карточка компоненті |
| `assets/js/app.js` | Сақтау/жүктеу, тексеру, аналитика |
| `pb/pb_migrations/` | Дерекқор құрылымы, жылдамдық шектеуі, резервтік көшірме |
| `pb/pb_hooks/` | Сервер маршруттары (`/api/shirin/...`) |
| `deploy/` | Caddy және systemd |

Ескі нұсқалар (`card.html`, `assets/saroy|gul|sham|cake|balloons`) сақталған, бірақ беттерден сілтеме жоқ.

## Сақтаудың екі режимі

- **Сервер** (`shirin.day`, `shirin.kz`, жергілікті PocketBase `:8090`): құттықтау PocketBase-те сақталады, сілтеме қысқа — `https://shirin.day/g/<id>`.
- **Сілтеме ішінде** (GitHub Pages сияқты статикалық хостинг): сервер жоқ, құттықтау сілтеменің өзіне жазылады (`g.html#d=…`). Сілтеме кез келген құрылғыда ашылады, бірақ ұзын. Шағым мен аналитика бұл режимде жұмыс істемейді.

## Жергілікті іске қосу

PocketBase v0.40.6 (немесе v0.23+ кез келгені):

```bash
./pocketbase serve --http=127.0.0.1:8090 --dir=./pb_data \
  --hooksDir=./pb/pb_hooks --migrationsDir=./pb/pb_migrations --publicDir=.
```

Ашыңыз: `http://127.0.0.1:8090/index.html`. Әкімші: `http://127.0.0.1:8090/_/`.

## Серверге орнату (Serverspace, Алматы, Ubuntu)

1. Пайдаланушы мен папкалар:
   ```bash
   sudo useradd --system --home /srv/shirin shirin && sudo mkdir -p /srv/shirin/pb_data && sudo chown -R shirin: /srv/shirin
   ```
2. Сайт файлдары: `/srv/shirin/site` (осы репозиторий).
3. PocketBase: github.com/pocketbase/pocketbase/releases → `linux_amd64` → `/srv/shirin/pocketbase`.
4. Қызмет: `sudo cp deploy/shirin-pb.service /etc/systemd/system/ && sudo systemctl enable --now shirin-pb`.
5. Әкімші: `sudo -u shirin /srv/shirin/pocketbase superuser upsert EMAIL ҚҰПИЯСӨЗ --dir=/srv/shirin/pb_data`.
6. Caddy: `sudo apt install caddy`, `deploy/Caddyfile` → `/etc/caddy/Caddyfile`, `sudo systemctl reload caddy`.
7. DNS: `shirin.day`, `www.shirin.day`, `shirin.kz`, `www.shirin.kz` → сервер IP (A жазба).

Миграция өзі қосады: жылдамдық шектеуі (бір IP-ден минутына 8 құттықтау), күнделікті резервтік көшірме 03:30 Алматы (14 данасы сақталады, `pb_data/backups`), Caddy артындағы нақты IP. Резервтік көшірмені басқа серверге де (Қазақстан ішінде) көшіріп тұру ұсынылады.

## Модерация

Әкімші панелі → `greetings` → жазбада `hidden = true` → сілтеме «Құттықтау табылмады» көрсетеді.
Шағымдар: `reports` (құттықтауға сілтемесімен, `status`: new / reviewed).

## Аналитика

Оқиғалар `events` жиынында сақталады. Есімдер, құттықтау мәтіндері, IP сақталмайды.

| Оқиға | Қашан |
|---|---|
| `home_view` | Басты бет ашылды |
| `cta_click` | «Құттықтау жасау» басылды (`place`: header / hero / final) |
| `template_select` | Үлгі таңдалды (`place`: home / editor) |
| `create_start` | Редакторда алғашқы өзгеріс жасалды |
| `create_complete` | Құттықтау сақталды |
| `share_click` | Бөлісу түймесі басылды (`channel`: whatsapp / copy / native) — жеткізілгенін білдірмейді |
| `greeting_view` | Құттықтау беті ашылды (`place=preview` — автордың өзі «Ашып көру» арқылы) |

Конверсиялар (тек әкімші): `GET /api/shirin/stats?days=30`, `Authorization: <superuser token>`.

- `visitor_to_creator` — басты бетті ашқан сессиялардың қаншасы құттықтау жасады
- `creation_completion` — өңдеуді бастағандардың қаншасы аяқтады
- `share_click` — жасағандардың қаншасы бөлісу түймесін басты
- `greeting_view` — жасалған құттықтаулардың қаншасы басқа адамда ашылды

Сессия — `sessionStorage`-дегі кездейсоқ белгі (бір бет қойындысы), адамды анықтамайды.
