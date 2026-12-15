# AGENTS.md

## Project

«Запись на звонок» — учебный сервис бронирования времени. Контракт описан на TypeSpec, из него генерируются OpenAPI и TypeScript SDK. API — Fastify, фронтенд — React + Vite.

## Commands

- Setup: `mise run setup`
- Dev: `mise run dev` (API `:3000`, web `:5173`)
- Dev status / logs / stop: `mise run dev:status`, `mise run dev:logs`, `mise run dev:stop`
- All checks: `mise run check`
- Lint: `mise run lint`
- Typecheck: `mise run typecheck`
- Tests: `mise run test`
- Browser test against the running API and web app: `mise run test:e2e`
- Build: `mise run build`
- Fix formatting and lint: `mise run check:fix`
- Regenerate contract and SDK: `mise run generate`

## Layout

- `packages/contract` — TypeSpec-контракт и сгенерированный `openapi/openapi.yaml`
- `packages/api-client` — сгенерированные types, SDK и Zod-схемы
- `apps/api` — Fastify API
- `apps/web` — React + Vite
- `apps/web/e2e` — браузерный тест Playwright на запущенном приложении
- `playwright.config.ts` — конфигурация браузерного теста
- `REVIEW.md` — критерии ревью для календаря; их получает авторевью
- `.github/workflows/review.yml` — независимое авторевью на событии `pull_request`
- `scripts/check-generated.mjs` — проверка актуальности генерации, включая новые файлы
- `.agents/skills` — проектные скиллы; тот же набор доступен агенту на раннере GitHub Actions
- `mise.toml` — версии инструментов и задачи
- `hk.pkl` — Git-хуки
- `release-please-config.json` и `.release-please-manifest.json` — настройки релизов
- `.github/workflows/ci.yml` — CI
- `.github/workflows/opencode.yml` — агент OpenCode по командам в issue и PR
- `.github/workflows/release-please.yml` — release-PR по Conventional Commits

## Rules

- Коммиты — Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`, `build:`, `ci:`. Сообщение в императиве, <= 72 символов.
- Коммит реализации ссылается на закрываемый тикет: `feat: запись на свободный слот (#12)`. GitHub превращает номер в ссылку, и по истории видно, какой коммит какую задачу делал.
- Не редактируй `packages/contract/openapi/**` и `packages/api-client/src/generated/**` вручную. Меняй TypeSpec и запускай `mise run generate`.
- Не редактируй `.github/workflows/hexlet-check.yml`.
- TypeScript зафиксирован на 6.0.3: hey-api 0.99 несовместим с TypeScript 7.
- Перед коммитом должен проходить `mise run check`.
- Доменные правила живут в TypeSpec-контракте; сервер реализует контракт и проверяется тестами.
- Браузерный тест в `apps/web/e2e` работает с запущенными API и web и не подменяет ответы API бронирования; коды и тела ответов проверяются Zod-схемами из `@app/api-client/zod`.
- Аудит по расписанию — `.github/workflows/audit.yml`: ежедневный `schedule` и ручной `workflow_dispatch` (`demo`, `demo_case`), сбор отчёта через `curl` по переменной `APP_URL`, агент ищет дубли по строке `audit-fingerprint` и создаёт issue только по новой находке; учебные отчёты лежат в `docs/audit/`, рабочие отчёты — в игнорируемом `audit-reports/`.
- Версии и `CHANGELOG.md` ведёт release-please по Conventional Commits; не правь их вручную.
- Окно записи: 14 календарных дат сегодня…сегодня+13, `Europe/Moscow`, Пн–Пт 09:00–17:00 без праздников, шаг 15 минут.
- Агента в GitHub Actions вызывают комментарием `/oc` или `/opencode` от владельца, участника или коллаборатора; боты и PR из форков прогон не запускают. Модель и набор команд заданы в `.github/workflows/opencode.yml`.
- В `opencode.jsonc` используй `permission` (OpenCode 1) — на раннере запускается именно он. Поле `permissions` из OpenCode 2 там падает с ошибкой. Версия CLI зафиксирована в `mise.toml` (`opencode = "1.19.6"`), потому что авторевью запускает CLI напрямую.
- Авторевью pull request — отдельный воркфлоу `.github/workflows/review.yml` на событии `pull_request`; критерии проверки лежат в `REVIEW.md`, права агента ограничены чтением. Правку по замечаниям запускает человек командой `/oc`, а не само ревью.
- Бюджет запусков на PR проверяется в `.github/workflows/opencode.yml` до вызова модели. Счётчик — история запусков воркфлоу `OpenCode` (`run-name` с номером PR, `run_attempt`), поэтому токен агента не должен иметь прав на `actions`.

## Agent skills

### Issue tracker

Tasks and specs live in this repo's GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`. Исторические спецификации и решения первого проекта остаются в issues репозитория `Denis33l/ai-for-developers-project-386`; ссылки — в README и `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles, each label string equal to its name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
