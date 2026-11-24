{{ config(materialized='view', schema='analitica') }}

-- Una fila por OT y tipo de insumo, sin repetir por cargo
with base as (
    select distinct nro_ot, equipo, actividad, 'material' as tipo_insumo,
           tipo_material as insumo, cant_material_est as cant_est, cant_material_real as cant_real
    from {{ ref('vw_consulta_mantenimiento') }}
    where tipo_material is not null
    union
    select distinct nro_ot, equipo, actividad, 'repuesto',
           tipo_repuesto, cant_repuesto_est, cant_repuesto_real
    from {{ ref('vw_consulta_mantenimiento') }}
    where tipo_repuesto is not null
    union
    select distinct nro_ot, equipo, actividad, 'consumible',
           tipo_consumible, cant_consumo_est, cant_consumo_real
    from {{ ref('vw_consulta_mantenimiento') }}
    where tipo_consumible is not null
)
select nro_ot, equipo, tipo_insumo, insumo,
       sum(cant_est)  as cant_est,
       sum(cant_real) as cant_real,
       round(100.0 * (sum(cant_real) - sum(cant_est)) / nullif(sum(cant_est), 0), 1) as desv_pct
from base
group by nro_ot, equipo, tipo_insumo, insumo
