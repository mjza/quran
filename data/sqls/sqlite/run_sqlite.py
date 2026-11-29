import logging
import re
import sqlite3
from pathlib import Path


SQLITE_DIR = Path(__file__).resolve().parent
TEXT_DIR = SQLITE_DIR / "text"
TRANSLATION_DIR = SQLITE_DIR / "translation"
DATABASE_PATH = SQLITE_DIR.parents[1] / "quran.sqlite"
CREATE_TABLE_PATTERN = re.compile(
    r"\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"
    r"(?:`([^`]+)`|\"([^\"]+)\"|\[([^\]]+)\]|([A-Za-z_][A-Za-z0-9_]*))",
    re.IGNORECASE,
)
LOGGER = logging.getLogger(__name__)
logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
    )
LOGGER.info("Using database: %s", DATABASE_PATH)


def _header_value(sql: str, field: str, file_path: Path) -> str:
    match = re.search(
        rf"^--\s*{re.escape(field)}:\s*(.*?)\s*$", sql, re.MULTILINE
    )
    if match is None:
        raise ValueError(f"Missing {field} header in {file_path}")
    return match.group(1)


def _execute_script(
    connection: sqlite3.Connection,
    file_path: Path,
    *,
    replace_existing_tables: bool = False,
) -> str:
    LOGGER.info("Executing: %s", file_path.relative_to(SQLITE_DIR))
    sql = file_path.read_text(encoding="utf-8-sig")
    sql = re.sub(
            r"\\'(?!\s*\)[,;]?\s*$)",
            "''",
            sql,
            flags=re.MULTILINE,
        )
    if replace_existing_tables:
        table_names = [
            next(group for group in match.groups() if group is not None)
            for match in CREATE_TABLE_PATTERN.finditer(sql)
        ]
        drops = "\n".join(
            'DROP TABLE IF EXISTS "{}";'.format(table_name.replace('"', '""'))
            for table_name in table_names
        )
        sql = f"{drops}\n{sql}"

    try:
        connection.executescript(sql)
    except sqlite3.Error as error:
        LOGGER.error("Failed to execute %s: %s", file_path, error)
        raise RuntimeError(f"Failed to execute {file_path}: {error}") from error
    return sql


def load_database(database_path: Path = DATABASE_PATH) -> None:
    connection = sqlite3.connect(database_path)
    try:
        for sql_file in sorted(TEXT_DIR.glob("*.sql")):
            _execute_script(connection, sql_file, replace_existing_tables=True)

        translations_file = TRANSLATION_DIR / "translations.sql"
        _execute_script(connection, translations_file)

        for sql_file in sorted(TRANSLATION_DIR.glob("*.sql")):
            if sql_file == translations_file:
                continue

            sql = _execute_script(connection, sql_file)
            language = _header_value(sql, "Language", sql_file)
            name = _header_value(sql, "Name", sql_file)
            translator = _header_value(sql, "Translator", sql_file)
            id = _header_value(sql, "ID", sql_file)

            try:
                cursor = connection.execute(
                    'UPDATE translations SET "table" = ?, "sql_file" = ? '
                    "WHERE language = ? AND name = ? AND translator = ?",
                    (
                        sql_file.stem.replace(".", "_"),
                        id,
                        language,
                        name,
                        translator,
                    ),
                )
            except sqlite3.Error as error:
                raise RuntimeError(
                    f"Failed to update translation metadata for {sql_file}: {error}"
                ) from error

            if cursor.rowcount != 1:
                raise ValueError(
                    f"Expected one translations row for {sql_file}, "
                    f"found {cursor.rowcount}"
                )
        connection.commit()
    finally:
        connection.close()


if __name__ == "__main__":
    load_database()
