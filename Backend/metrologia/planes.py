# =====================================================
# QUE ORDENES SON DE METROLOGIA
# =====================================================
# El criterio exige los planes "PLAN 01xx": cuentan todos, digan o no METROLOGIA.
#   PLAN 0101 -METROLOGIA TANQUE 3000LTS
#   PLAN 0141 - METROLOGIA CALDEROS
# Se busca en el texto breve de la orden y en el de su posicion del plan (IP18).
# Lo usan el modulo Metrologia, que mide esas ordenes, y la consulta de ordenes
# preventivas, que las marca para que WCM Preventivo no las cuente.

ES_PLAN_01 = r"{} ~* '\mPLAN[^A-Z0-9]*01[0-9]{{2}}(?![0-9])'"

TEXTO_POSICION = "CONCAT_WS(' ', texto_posicion_mantenimiento, descripcion)"

# Solo las que tienen plan de mantenimiento
SQL_ORDENES_PLAN_01 = f"""
WITH posiciones AS MATERIALIZED (
    SELECT DISTINCT plan_mantenimiento_preventivo::text AS plan,
           COALESCE(equipo::text, '') AS equipo
    FROM public."Pos_Plan_Mantenimiento"
    WHERE plan_mantenimiento_preventivo IS NOT NULL
      AND {ES_PLAN_01.format(TEXTO_POSICION)}
)
SELECT o.orden
FROM public.ordenes o
WHERE o.plan_mant_prev IS NOT NULL
  AND ({ES_PLAN_01.format("COALESCE(o.texto_breve, '')")}
       -- Posicion sin equipo: vale para todo el plan
       OR o.plan_mant_prev::text IN (SELECT plan FROM posiciones WHERE equipo = '')
       OR (o.plan_mant_prev::text, COALESCE(o.equipo::text, '')) IN (SELECT plan, equipo FROM posiciones))
"""
