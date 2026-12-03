#!/usr/bin/env python3
"""Datos sintéticos reproducibles (semilla fija) para BienestarOLTP.

Uso:  python generar_seed.py   -> escribe 01_seed_oltp.sql junto a este archivo.
Requiere haber ejecutado 01_oltp.sql (catálogos e ids base).
"Hoy" de la demostración: 2026-12-07 (variable APP_TODAY de la API).

  * 360 estudiantes (190 F / 170 M), códigos 1001-1360, 5 escuelas en 2 facultades
  * 3 olas con 25 respuestas por encuesta; SWLS ~23 con leve alza, balance ~+3, florecimiento ~41
  * 15 semanas (17-ago a 29-nov) de interacciones, actividades y cierres; algunas semanas vacías
  * correlación positiva moderada entre horas significativas, actividad y bienestar
  * EFECTO SIMULADO de la solución: quien aplica al menos una recomendación entre dos mediciones gana EFECTO_REC (2,6) puntos de SWLS
    en la siguiente. Es un supuesto del generador para poder demostrar la medición, no un hallazgo; el informe lo declara como dato simulado.
  * 1001-1012: ola 3 y semana del 30-nov pendientes. 1359 y 1360: nuevos, sin consentimiento ni datos
"""
import math
import os
import random
from datetime import date, timedelta

rng = random.Random(20260817)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "01_seed_oltp.sql")

INICIO = date(2026, 8, 17)
HOY = date(2026, 12, 7)
OLAS = {1: (date(2026, 8, 17), date(2026, 8, 30)),
        2: (date(2026, 10, 5), date(2026, 10, 18)),
        3: (date(2026, 12, 1), date(2026, 12, 6))}   # la ola 3 sigue abierta hasta el 14-dic
SEMANAS = [INICIO + timedelta(days=7 * i) for i in range(15)]
SEMANA_ABIERTA = date(2026, 11, 30)
N_EST, N_F = 360, 190
DEMO = set(range(1001, 1013))
NUEVOS = {1359, 1360}
SWLS_ESCUELA = {1: 22.4, 2: 23.0, 3: 20.4, 4: 24.4, 5: 25.7}
EFECTO_REC = 2.6   # puntos de SWLS que gana, en la medición siguiente, quien aplicó al menos una recomendación entre dos mediciones


def clip(x, lo, hi):
    return max(lo, min(hi, x))


def poisson(lam):
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        k += 1
        p *= rng.random()
        if p <= limit:
            return k - 1


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, date):
        return "'%s'" % v.isoformat()
    if isinstance(v, str):
        return "N'%s'" % v.replace("'", "''")
    return str(v)


lines = ["/* Datos sintéticos generados por generar_seed.py (semilla fija). No editar a mano. */",
         "SET QUOTED_IDENTIFIER ON;", "GO", "USE BienestarOLTP;", "GO", "SET NOCOUNT ON;", "SET DATEFORMAT ymd;", "GO"]


def emit(table, cols, rows, identity=False):
    for i in range(0, len(rows), 900):
        if identity:
            lines.append("SET IDENTITY_INSERT %s ON;" % table)
        lines.append("INSERT INTO %s (%s) VALUES" % (table, ",".join(cols)))
        lines.append(",\n".join("(" + ",".join(q(v) for v in r) + ")" for r in rows[i:i + 900]) + ";")
        if identity:
            lines.append("SET IDENTITY_INSERT %s OFF;" % table)
        lines.append("GO")


def balanced_items(total, n, lo, hi):
    """Reparte un puntaje total objetivo en n respuestas enteras dentro de la escala, con algo de ruido."""
    vals = [int(clip(round(total / n + rng.gauss(0, 0.8)), lo, hi)) for _ in range(n)]
    target = int(clip(round(total), n * lo, n * hi))
    while sum(vals) != target:
        i = rng.randrange(n)
        step = 1 if sum(vals) < target else -1
        if lo <= vals[i] + step <= hi:
            vals[i] += step
    return vals


# --- Estudiantes -----------------------------------------------------------
sexos = ["F"] * N_F + ["M"] * (N_EST - N_F)
rng.shuffle(sexos)
students = []
for i in range(N_EST):
    cod = 1001 + i
    esc = 3 if cod == 1001 else 1 + i % 5
    r = rng.random()
    edad = rng.randint(18, 20) if r < 0.45 else rng.randint(21, 23) if r < 0.83 else rng.randint(24, 29)
    nac = date(INICIO.year - edad, 1, 1) + timedelta(days=rng.randint(0, 200))   # cumple antes del 17-ago
    ciclo = int(clip(round(edad - 16.5 + rng.gauss(0, 1.3)), 1, 10))
    ing = rng.random()
    rango = 4 if ing < 0.10 else 1 if ing < 0.40 else 2 if ing < 0.80 else 3
    z = rng.gauss(0, 1)                                    # bienestar latente
    soc = 0.5 * z + math.sqrt(0.75) * rng.gauss(0, 1)      # sociabilidad
    act = 0.4 * z + math.sqrt(0.84) * rng.gauss(0, 1)      # hábito de actividad
    if cod == 1001:
        z, soc, act = -1.1, -0.6, -0.8
    gusto = rng.gauss(0, 0.42)                              # estilo personal al valorar interacciones
    students.append(dict(gusto=gusto, cod=cod, esc=esc, sexo=sexos[i], nac=nac, ciclo=ciclo, rango=rango, edad=edad, z=z, soc=soc, act=act))

emit("ESTUDIANTE", ["cod_estudiante", "id_escuela", "id_rango", "sexo", "fecha_nacimiento"],
     [(s["cod"], s["esc"], s["rango"], s["sexo"], s["nac"]) for s in students])
emit("MATRICULA", ["cod_estudiante", "id_periodo", "ciclo"], [(s["cod"], 1, s["ciclo"]) for s in students])

# --- Usuarios (USUARIO.rol: ESTUDIANTE, BIENESTAR) -------------------
users = [(None, "bienestar@demo.edu", "BIENESTAR"), (None, "acompanamiento@demo.edu", "BIENESTAR")]
users += [(s["cod"], "estudiante%d@demo.edu" % s["cod"], "ESTUDIANTE") for s in students]
emit("USUARIO", ["cod_estudiante", "correo", "rol"], users)

# --- Consentimiento (~85 % acepta el seguimiento) ---------------------------
cons = []
for s in students:
    if s["cod"] in NUEVOS:
        continue
    ok = 1 if s["cod"] in DEMO or rng.random() < 0.85 else 0
    cons.append((s["cod"], "1.0", ok, "2026-08-17 08:%02d:00" % rng.randint(0, 59)))
emit("CONSENTIMIENTO", ["cod_estudiante", "version", "acepta_seguimiento", "fecha_aceptacion"], cons)

# --- Recomendaciones (las de APOYO se crean en 02_seed_acompanamiento.sql a partir de los seguimientos) ----
TEXTOS = {
    "INTERACCION": "Agenda esta semana un encuentro con una persona cercana o únete a una actividad grupal de tu escuela.",
    "ACTIVIDAD": "Prueba una caminata de al menos 10 minutos en dos o tres días de la semana.",
    "AUTOCUIDADO": "Reserva pausas breves para respirar o estirarte entre tus actividades de estudio.",
}
APLICA = {1: (0.37, 0.12, 0.23), 2: (0.43, 0.11, 0.21), 3: (0.54, 0.09, 0.16)}  # aplicada, descartada, vista
FECHAS_REC = {1: (date(2026, 8, 31), 5), 2: (date(2026, 10, 19), 5), 3: (date(2026, 12, 2), 4)}
recs = []
for s in students:
    if s["cod"] in NUEVOS:
        continue
    for ola in (1, 2, 3):
        for _ in range(rng.choices([0, 1, 2], [0.35, 0.5, 0.15])[0]):
            cat = rng.choices(list(TEXTOS), [0.42, 0.35, 0.23])[0]
            ap, des, vis = APLICA[ola]
            x = rng.random()
            estado = "APLICADA" if x < ap else "DESCARTADA" if x < ap + des else "VISTA" if x < ap + des + vis else "NUEVA"
            ini, span = FECHAS_REC[ola]
            origen = "IA" if rng.random() < 0.45 else "REGLA"
            recs.append((s["cod"], ini + timedelta(days=rng.randint(0, span)), cat, TEXTOS[cat], origen, estado))
REC_APLICADAS = {}   # cod -> fechas en que aplicó una recomendación
for r in recs:
    if r[5] == 'APLICADA':
        REC_APLICADAS.setdefault(r[0], []).append(r[1])

# --- Encuestas: 25 respuestas (SWLS 1-5, SPANE 6-17, Florecimiento 18-25) ----
SPANE_P = {1, 3, 5, 7, 10, 12}     # números de ítem de afecto positivo
enc, resp, id_enc = [], [], 0
for s in students:
    if s["cod"] in NUEVOS:
        continue
    base = SWLS_ESCUELA[s["esc"]] + 2.7 * s["z"] + 0.5 * s["soc"] + 0.4 * s["act"]
    previa = None                                          # fecha de la encuesta anterior de este estudiante
    for ola in (1, 2, 3):
        if ola == 3 and s["cod"] in DEMO:
            continue
        if s["cod"] != 1001 and rng.random() < 0.04:
            continue                                      # no respondió la ola
        id_enc += 1
        ini, fin = OLAS[ola]
        fecha_enc = ini + timedelta(days=rng.randint(0, (fin - ini).days))
        enc.append((id_enc, s["cod"], ola, fecha_enc))
        # efecto simulado: aplicar recomendaciones entre la encuesta anterior y esta mejora el SWLS (misma regla que "Aplicó" en el ETL)
        aplico = previa is not None and any(previa < f <= fecha_enc for f in REC_APLICADAS.get(s["cod"], []))
        swls = clip(base + (-0.45, 0.0, 0.45)[ola - 1] + (EFECTO_REC if aplico else 0.0) + rng.gauss(0, 1.9), 5, 35)
        previa = fecha_enc
        if s["cod"] == 1001:
            swls = (22, 17)[ola - 1]                      # caída entre mediciones: caso de demostración
        zz = clip((swls - 23) / 5 + rng.gauss(0, 0.5), -2.5, 2.5)
        ap = clip(19.2 + 3.0 * zz + rng.gauss(0, 1.8), 6, 30)
        an = clip(16.8 - 2.6 * zz + rng.gauss(0, 1.8), 6, 30)
        flor = clip(41.2 + 5.5 * zz + rng.gauss(0, 3.0), 8, 56)
        for item, v in zip(range(1, 6), balanced_items(swls, 5, 1, 7)):
            resp.append((id_enc, item, v))
        pos = iter(balanced_items(ap, 6, 1, 5))
        neg = iter(balanced_items(an, 6, 1, 5))
        for numero in range(1, 13):
            resp.append((id_enc, 5 + numero, next(pos) if numero in SPANE_P else next(neg)))
        for numero, v in enumerate(balanced_items(flor, 8, 1, 7), start=1):
            resp.append((id_enc, 17 + numero, v))
emit("ENCUESTA_BIENESTAR", ["id_encuesta", "cod_estudiante", "id_ola", "fecha_aplicacion"], enc, identity=True)
emit("RESPUESTA", ["id_encuesta", "id_item", "valor"], resp)

# --- Registros semanales ----------------------------------------------------
# El tipo de interacción se resuelve en SQL por (vínculo, modalidad), sin asumir sus ids. Vínculos: 1 Familia, 2 Pareja, 3 Amistades, 4 Compañeros
# ACTIVIDAD: 1 Caminata, 2 Deporte colectivo, 3 Gimnasio, 4 Yoga, 5 Meditación
inter, acts, cierres = [], [], []
for s in students:
    if s["cod"] in NUEVOS:
        continue
    semanas = SEMANAS + ([SEMANA_ABIERTA] if s["cod"] in DEMO else [])
    joven = s["edad"] <= 20
    for lunes in semanas:
        abierta = lunes == SEMANA_ABIERTA
        vacia = not abierta and rng.random() < 0.03
        olvido = not abierta and not vacia and rng.random() < 0.025   # registró pero no cerró
        if not abierta and not olvido:
            cierres.append((s["cod"], lunes, "%s 20:00:00" % (lunes + timedelta(days=6)).isoformat()))
        if vacia:
            continue
        lam = 7.1 * math.exp(0.22 * s["soc"]) * (1.08 if joven else 0.96)
        for _ in range(poisson(lam)):
            v = rng.choices([1, 2, 3, 4], [0.27, 0.15, 0.33, 0.25])[0]
            mod = 1 if rng.random() < 0.67 else 2
            dur = round(clip(rng.lognormvariate(0.45, 0.5), 0.25, 8), 2)
            val = int(clip(round(4.08 + 0.22 * s["soc"] + s["gusto"] + (0.15 if mod == 1 else -0.2) - (0.35 if v == 4 else 0)
                                 + (0.08 if s["sexo"] == "F" else -0.08) + rng.gauss(0, 0.85)), 1, 5))
            inter.append((s["cod"], v, mod, lunes + timedelta(days=rng.randint(0, 6)), dur, val))
        p_fis = clip(0.42 + 0.13 * s["act"] - (0.04 if not joven else 0), 0.01, 0.85)
        p_auto = clip(0.12 + (0.05 if not joven else 0) + (0.03 if s["sexo"] == "F" else 0), 0.02, 0.5)
        for d in range(7):
            fecha = lunes + timedelta(days=d)
            if rng.random() < p_fis:
                a = rng.choices([1, 2, 3], [0.46, 0.25 if s["sexo"] == "F" else 0.36, 0.29])[0]
                acts.append((s["cod"], a, fecha, int(clip(rng.gauss(48, 20), 10, 150))))
            elif rng.random() < 0.04:
                acts.append((s["cod"], 1, fecha, rng.randint(3, 9)))        # menos de 10 min: no cuenta como día
            if rng.random() < p_auto:
                a = rng.choices([4, 5], [0.6, 0.4])[0]
                acts.append((s["cod"], a, fecha, int(clip(rng.gauss(32, 12), 5, 90))))

lines += ["CREATE TABLE #inter (n INT IDENTITY(1,1), cod INT, v INT, m INT, fecha DATE, horas DECIMAL(5,2), val TINYINT);", "GO"]
emit("#inter", ["cod", "v", "m", "fecha", "horas", "val"], inter)
lines += ["INSERT INTO REGISTRO_INTERACCION (cod_estudiante, id_tipo_inter, fecha, duracion_horas, valoracion)",
          "SELECT i.cod, t.id_tipo_inter, i.fecha, i.horas, i.val FROM #inter i",
          "JOIN TIPO_INTERACCION t ON t.id_vinculo = i.v AND t.id_modalidad = i.m ORDER BY i.n;", "DROP TABLE #inter;", "GO"]
emit("REGISTRO_ACTIVIDAD", ["cod_estudiante", "id_actividad", "fecha", "duracion_min"], acts)
emit("REGISTRO_SEMANAL", ["cod_estudiante", "semana_inicio", "fecha_cierre"], cierres)

emit("RECOMENDACION", ["cod_estudiante", "fecha", "categoria", "texto", "origen", "estado"], recs)

lines.append("PRINT 'Seed OLTP: %d estudiantes, %d encuestas, %d respuestas, %d interacciones, %d actividades, %d semanas';"
             % (N_EST, len(enc), len(resp), len(inter), len(acts), len(cierres)))
lines.append("GO")
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(lines) + "\n")
print("OK | est=%d enc=%d resp=%d int=%d act=%d sem=%d rec=%d" %
      (N_EST, len(enc), len(resp), len(inter), len(acts), len(cierres), len(recs)))
