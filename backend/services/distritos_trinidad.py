"""
Distritos Urbanos de Trinidad (GAMT): 81 Juntas Vecinales (OTBs) en 8 distritos y clasificador de zonas.
Fuente única usada por docs_tesis/scripts/asignar_distritos_trinidad.py y por GET /api/ende/resumen-distrital.
"""
import re
import unicodedata
from typing import List, Optional, Tuple

DISTRITOS_OFICIALES = {
    "Distrito 1": ["CASCO VIEJO", "CENTRO", "PLAZA PRINCIPAL"],
    "Distrito 2": ["BELEN", "FATIMA CENTRAL", "ARROYO CHICO", "LOS PENOCOS", "13 DE ABRIL", "23 DE MARZO", "STA. MARIA", "CONAVI"],
    "Distrito 3": ["POMPEYA", "MOXOS", "4 DE FEBRERO", "VILLA CORINA", "SAN JUAN", "25 DE DICIEMBRE", "PAILON", "GERMAN BUSCH", "30 DE AGOSTO", "18 DE AGOSTO", "PLATAFORMA", "PANTANAL", "VENECIA"],
    "Distrito 4": ["SAN VICENTE", "SAN ANTONIO", "SANTA MARIA", "STA. CRUZ SUR", "SANTA CRUZ SUR", "PEDRO MARBAN", "MACHETERO", "27 DE MAYO", "1RO. DE MAYO", "PRIMERO DE MAYO", "MANGALITO", "TRIUNFO", "VILLA XIMENA", "SANTA ANITA", "URB. MARIN", "VILLA MARIN", "PEDRO I. MUIBA", "6 DE AGOSTO", "V. MONASTERIO", "VILLA MONASTERIO", "TOCOPILLA", "SAN LUIS", "30 DE NOVIEMBRE", "VIRGEN DE LORETO", "VILLA LAGUNA BOMBA", "LAGUNA BOMBA", "EL RECREO"],
    "Distrito 5": ["24 DE SEPTIEMBRE", "SAN JOSE", "NTRA. SRA. DE FATIMA", "NUESTRA SENORA DE FATIMA"],
    "Distrito 6": ["6 DE SEPTIEMBRE", "CIPRIANO BARACE", "PAITITI", "21 DE SEPTIEMBRE", "VILLA CONCHITA", "26 DE ENERO", "COTOCA", "N. SRA. DE LA MERCED", "NUESTRA SENORA DE LA MERCED", "EL PROGRESO", "NUEVA TRINIDAD I", "NUEVA TRINIDAD"],
    "Distrito 7": ["BELLO HORIZONTE NORTE", "BELLO HORIZONTE", "LOS TOCOS", "12 DE ABRIL", "24 DE AGOSTO", "LAS BRISAS", "FLORIDA", "NUEVO AMANECER", "VILLA VECINAL", "TAHUICHI", "VILLA LOLITA", "6 DE JUNIO", "PROFESIONALES", "SANDUNGA", "SITRALUZ", "20 DE AGOSTO"],
    "Distrito 8": ["EL CARMEN", "CHAPARRAL", "VILLA MAGDALENA", "30 DE JULIO", "URB. MANA", "LIBERTAD", "URB. EL PALMAR", "EL PALMAR", "URB. UNIV", "24 DE JULIO", "25 DE AGOSTO", "LA NINA AUTONOMICA", "MARIA JESUS", "MERALISA", "SAN PEDRO II", "URB. SAN ANTONIO", "CAMPUS UNIVERSITARIO"],
}

# Variantes abreviadas que aparecen en direcciones ENDE -> OTB oficial (validadas sobre los 59 medidores)
ALIAS = {
    "24 DE SEPT": "24 DE SEPTIEMBRE",
    "25 DE DIC": "25 DE DICIEMBRE",
    "B HORIZONTE": "BELLO HORIZONTE",
    "NINA AUTONOMA": "LA NINA AUTONOMICA",
    "N AUTONOMA": "LA NINA AUTONOMICA",
    "MAGDALENA": "VILLA MAGDALENA",
    "UNIVERSITARIA": "URB. UNIV",
    "N TRINIDAD": "NUEVA TRINIDAD",
    "ZONA CENTRAL": "CENTRO",
    "CENTRAL": "CENTRO",
}

# Regla auxiliar (solo si no hay ninguna OTB): calles del casco viejo alrededor de la Plaza Principal -> Distrito 1
CALLES_CASCO_VIEJO = ["SUCRE", "COCHABAMBA", "CBBA", "LA PAZ", "BOLIVAR", "9 DE ABRIL", "FELIX PINTO", "F PINTO"]

# Referencias de calle/sector confirmadas por el tesista sobre los 54 medidores válidos (dic. 2026).
# Tienen prioridad sobre la OTB genérica de la zona (p. ej. "Zona Paitití" o "San José / Santos Noco").
# Coinciden por prefijo ("18 DE NOV" cubre NOVBRE/NOVIEMBRE; "M VILLAVI" cubre VILLAVICENCIO). Se evalúan en este orden.
REFERENCIAS_PRIORITARIAS = {
    "Distrito 1": ["FELIX SATTORI", "FELIX SATTORY", "FE SATTORY", "18 DE NOV"],
    "Distrito 3": ["M PASCUAL", "HER VELARDE", "H VELARDE", "SICUANA"],
    "Distrito 4": ["M VILLAVI", "TARIJA", "AV EJERCITO", "NESTOR SUAREZ", "NES SUAREZ", "N SUAREZ", "STOS NOCO", "SANTOS NOCO"],
    # Lote de 16 nuevos (dic. 2026): el tramo de la Av. Santa Cruz de los 4 suministros de la carpeta Distrito 5
    "Distrito 5": ["AV STA CRUZ", "AV SANTA CRUZ"],
    "Distrito 6": ["AV TRINIDAD", "24 DE JUNIO", "LAS CACHUELAS"],
    "Distrito 8": ["PROV UNIDAS", "BERTHA"],
}

AMBIGUOS = {"STA MARIA", "SANTA MARIA", "23 DE MARZO"}
CLAVES_CENTRO = ["CENTRO", "CENTRAL", "BELEN", "PLAZA"]
CLAVES_SUR = ["SUR", "MUIBA", "UNIV", "UNIVERSITARI", "CAMPUS"]


def normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode().upper()
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9]+", " ", t)).strip()


# (término normalizado, distrito o None si es ambiguo); más largos primero -> compuestos ganan
_TERMINOS: List[Tuple[str, Optional[str]]] = []
for _d, _otbs in DISTRITOS_OFICIALES.items():
    for _o in _otbs:
        _n = normalizar(_o)
        _TERMINOS.append((_n, None if _n in AMBIGUOS else _d))
_OTB_A_DISTRITO = {normalizar(o): d for d, otbs in DISTRITOS_OFICIALES.items() for o in otbs}
for _a, _o in ALIAS.items():
    _TERMINOS.append((normalizar(_a), _OTB_A_DISTRITO[normalizar(_o)]))
_TERMINOS.sort(key=lambda x: -len(x[0]))


def _tiene(texto: str, claves: List[str]) -> bool:
    return any(re.search(rf"\b{re.escape(c)}", texto) for c in claves)


def _desempatar(termino: str, contexto: str) -> str:
    if termino == "23 DE MARZO":
        return "Distrito 8" if _tiene(contexto, CLAVES_SUR) else "Distrito 2"
    # STA. MARIA / SANTA MARIA: centro/Belén -> D2, eje sur/Muiba -> D4; sin pista, la lista oficial literal
    if _tiene(contexto, CLAVES_CENTRO):
        return "Distrito 2"
    if _tiene(contexto, CLAVES_SUR):
        return "Distrito 4"
    return "Distrito 2" if termino == "STA MARIA" else "Distrito 4"


def distritos_en(texto: str, contexto: str = "") -> List[str]:
    """Distritos de las OTBs encontradas en `texto`, en orden de aparición (compuestos primero, sin solapes)."""
    t = normalizar(texto)
    ctx = normalizar(f"{texto} {contexto}")
    ocupado = [False] * len(t)
    hallados = []
    for term, dist in _TERMINOS:
        for m in re.finditer(rf"\b{re.escape(term)}\b", t):
            if any(ocupado[m.start():m.end()]):
                continue
            ocupado[m.start():m.end()] = [True] * (m.end() - m.start())
            hallados.append((m.start(), dist or _desempatar(term, ctx)))
    return [d for _, d in sorted(hallados)]


def clasificar(zona: str, direccion_auditoria: str = "") -> Tuple[Optional[str], str]:
    """Devuelve (distrito | None, método usado). La dirección de auditoría solo se usa en memoria."""
    texto = normalizar(f"{direccion_auditoria} {zona}")
    for dist, refs in REFERENCIAS_PRIORITARIAS.items():
        if _tiene(texto, [normalizar(r) for r in refs]):
            return dist, "Referencia de calle prioritaria"
    cands = distritos_en(zona, direccion_auditoria)
    metodo = "OTB en zona"
    if not cands and direccion_auditoria:
        cands, metodo = distritos_en(direccion_auditoria, zona), "OTB en dirección de auditoría"
    if not cands:
        if _tiene(normalizar(f"{zona} {direccion_auditoria}"), CALLES_CASCO_VIEJO):
            return "Distrito 1", "Regla auxiliar: calle del casco viejo"
        return None, "Sin coincidencia"
    if len(set(cands)) > 1:
        en_audit = [d for d in distritos_en(direccion_auditoria, zona) if d in cands]
        if en_audit and len(set(en_audit)) == 1:
            return en_audit[0], "Empate resuelto por dirección de auditoría"
        return cands[0], "Empate: primer barrio mencionado"
    return cands[0], metodo


if __name__ == "__main__":
    # Autocomprobación de las reglas de prioridad y desempate
    assert clasificar("URB. SAN ANTONIO")[0] == "Distrito 8"
    assert clasificar("Zona San Antonio")[0] == "Distrito 4"
    assert clasificar("BELLO HORIZONTE NORTE")[0] == "Distrito 7"
    assert clasificar("23 DE MARZO", "LADO UNIVERSIDAD EJE SUR")[0] == "Distrito 8"
    assert clasificar("23 DE MARZO", "CERCA BELEN")[0] == "Distrito 2"
    assert clasificar("STA. MARIA", "AV. PEDRO I. MUIBA")[0] == "Distrito 4"
    assert clasificar("Trinidad - Zona San Antonio / Paitití", "Z/SAN ANTONIO AV/GRAN PAITITI")[0] == "Distrito 4"
    assert clasificar("Trinidad - Zona Paitití / San Antonio", "AV. GRAN PAITITI")[0] == "Distrito 6"
    assert clasificar("Trinidad - Zona Paitití", "AV.LAS CACHUELAS/FTE.CEMENTERI")[0] == "Distrito 6"
    assert clasificar("Trinidad - Urb. 24 de Junio", "URB. 24 DE JUNIO MZ-E LOTE-6")[0] == "Distrito 6"
    assert clasificar("FE.SATTORY/H.ORTIZ R.IBANEZ")[0] == "Distrito 1"
    assert clasificar("FELIX SATTORY/AV.18 DE NOVBRE.")[0] == "Distrito 1"
    assert clasificar("SUCRE / TARIJA / AV EJERCITO")[0] == "Distrito 4"
    assert clasificar("24 DE SEPTIEMBRE / SAN JOSE")[0] == "Distrito 5"  # D5 sigue disponible para muestras nuevas
    assert clasificar("AV.STA.CRUZ/ESQ.BOLIVAR")[0] == "Distrito 5"
    assert clasificar("AV. STA. CRUZ ENTRE 6 DE AGOSTO CASI A.VACA DIEZ")[0] == "Distrito 5"
    assert clasificar("Trinidad - Zona Av. Santa Cruz")[0] == "Distrito 5"
    assert clasificar("C/NESTOR SUAREZ/ESQ.STA CRUZ")[0] == "Distrito 4"  # sin "AV": no cambia
    assert clasificar("URB. B. HORIZONTE-FTE. POLIDEP. PORTON TABLA")[0] == "Distrito 7"
    assert clasificar("RYS/CENTRAL")[0] == "Distrito 1"
    assert clasificar("FATIMA CENTRAL")[0] == "Distrito 2"
    assert clasificar("SUCRE/9 DE ABRIL COCHABAMBA")[0] == "Distrito 1"
    assert len({normalizar(o) for o in sum(DISTRITOS_OFICIALES.values(), [])}) == sum(map(len, DISTRITOS_OFICIALES.values()))
    print("OK: reglas de distritos verificadas")
