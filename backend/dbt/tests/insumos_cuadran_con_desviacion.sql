-- Falla si el material de vw_insumos_ot no coincide con vw_desviacion_ot
select d.nro_ot, d.material_est, i.total_est
from {{ ref('vw_desviacion_ot') }} d
left join (
    select nro_ot, sum(cant_est) as total_est
    from {{ ref('vw_insumos_ot') }}
    where tipo_insumo = 'material'
    group by nro_ot
) i on i.nro_ot = d.nro_ot
where coalesce(d.material_est, 0) <> coalesce(i.total_est, 0)
