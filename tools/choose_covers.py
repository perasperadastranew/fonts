"""Пересчитать выбор по измерениям из covers.csv. При смене шаблона нужен новый WebP."""
import csv
import json
from pathlib import Path

def choose(old, ratio, ink, paths, bends, axis_score, missing, letter):
    if missing or old == 64:
        return 64
    if old == 61:
        # Повтор мелких модулей забивает просветы, а тонкий штрих теряется.
        if ink < .08 and bends > 150:
            return 61
        if ink < .08 or paths >= 32:
            return 64
        if ink < .14 or paths >= 4:
            return 63 if axis_score >= 68 else 64
    if old == 62:
        # Рассеяние отнимает правую часть слишком широких или плотных знаков.
        if ratio < .8 and ink >= .68:
            return 64
        if (ratio > 1.30 and letter != 'Ж') or (ink > .70 and letter != 'Ж'):
            return 63 if ratio > 1.15 or axis_score >= 68 else 64
        if paths >= 3 and ratio < .85 and bends == 0:
            return 64
        if bends > 110:
            return 63 if axis_score >= 78 else 61
    return old

# Исключения визуальной проверки: у этих знаков баланс зависит от конкретного рисунка.
EDITORS = {
    'baymax': 61, 'data-twenty-cyrillic': 63, 'fascinate': 64,
    'jazzy': 64, 'steam': 64, 'yantar': 64,
}
PLACEHOLDERS = {'flow-block','flow-rounded','flow-circular'}


def selections():
    with Path(__file__).with_name('covers.csv').open(encoding='utf-8') as file:
        for x in csv.DictReader(file):
            slug = x['slug']
            auto = choose(int(x['prior']), float(x['ratio']), float(x['ink']),
                          int(x['paths']), int(x['bends']), int(x['axis_score']),
                          x['missing'], x['letter'])
            yield slug, 65 if slug in PLACEHOLDERS else EDITORS.get(slug, auto)


if __name__ == '__main__':
    print(json.dumps(dict(selections()), ensure_ascii=False))
