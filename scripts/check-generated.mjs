import { execFileSync } from "node:child_process";

const generatedPaths = ["packages/contract/openapi", "packages/api-client/src/generated"];

const status = execFileSync("git", ["status", "--porcelain", "--", ...generatedPaths], {
  encoding: "utf8",
});

if (status.trim() !== "") {
  console.error(
    "Сгенерированные файлы не совпадают с контрактом. Запустите `mise run generate` и закоммитьте результат.",
  );
  console.error("");
  console.error(status.trimEnd());
  process.exit(1);
}
