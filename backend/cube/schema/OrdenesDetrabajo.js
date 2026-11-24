cube(`OrdenesDeTrabajo`, {
  sql: `SELECT * FROM analitica.vw_desviacion_ot`,

  measures: {
    cantidadOts: {
      type: `countDistinct`,
      sql: `nro_ot`,
      title: `Cantidad de OT`
    },
    hhEstimadas: {
      type: `sum`,
      sql: `hh_est`,
      title: `HH estimadas`
    },
    hhReales: {
      type: `sum`,
      sql: `hh_real`,
      title: `HH reales`
    },
    materialEstimado: {
      type: `sum`,
      sql: `material_est`,
      title: `Material estimado`
    },
    materialReal: {
      type: `sum`,
      sql: `material_real`,
      title: `Material real`
    },
    desviacionHhPct: {
      type: `number`,
      sql: `ROUND(100.0 * (${hhReales} - ${hhEstimadas}) / NULLIF(${hhEstimadas}, 0), 1)`,
      title: `Desviación HH %`
    },
    desviacionMaterialPct: {
      type: `number`,
      sql: `ROUND(100.0 * (${materialReal} - ${materialEstimado}) / NULLIF(${materialEstimado}, 0), 1)`,
      title: `Desviación material %`
    }
  },

  dimensions: {
    nroOt: {
      sql: `nro_ot`,
      type: `string`,
      primaryKey: true,
      shown: true,
      title: `N° OT`
    },
    equipo: {
      sql: `equipo`,
      type: `string`
    },
    estadoOt: {
      sql: `estado_ot`,
      type: `string`,
      title: `Estado`
    },
    clasificacionOt: {
      sql: `clasificacion_ot`,
      type: `string`,
      title: `Clasificación`
    },
    fecha: {
      sql: `make_date(anio::int, mes::int, 1)`,
      type: `time`
    }
  }
});
