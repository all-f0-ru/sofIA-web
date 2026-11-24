# sofIA · cambios del backend (ES3, noviembre 2026)

El backend de sofIA (PostgreSQL, Airflow, dbt, Cube y n8n) corre con Docker Compose en el equipo del proyecto (`n8n-platform`). Esta carpeta guarda una copia de los archivos que se cambiaron en ES3, para que queden versionados. No contiene contraseñas, claves ni datos del cliente.

## Qué hay aquí

| Archivo | Dónde va en `n8n-platform` | Para qué |
|---|---|---|
| `dbt/models/vw_insumos_ot.sql` | `dbt_proyecto/models/` | Vista con una fila por OT e insumo (material, repuesto o consumible), sin duplicar por cargo |
| `dbt/tests/insumos_cuadran_con_desviacion.sql` | `dbt_proyecto/tests/` | Prueba automática: el material de `vw_insumos_ot` debe coincidir con `vw_desviacion_ot` en todas las OT |
| `cube/schema/OrdenesDetrabajo.js` | `cube/schema/` | Modelo de Cube sobre `analitica.vw_desviacion_ot`: cantidad de OT, horas hombre, material y desviaciones |
| `n8n/system_message_agente_ot_V27.txt` | Nodo **Agente OT** → *System Message* | Instrucción V27: qué vista usar según la pregunta, no sumar la vista de detalle, mostrar empates |

## Por qué se hicieron

En la prueba de 10 preguntas (8 de 10) el agente duplicó el material de una OT (160 y 180 en vez de 80 y 90) porque sumaba desde `vw_consulta_mantenimiento`, que repite cada OT por cargo. Se corrigió con la vista `vw_insumos_ot`, su prueba en dbt y la instrucción V27. En la segunda prueba la respuesta fue correcta.

## Cómo aplicar

```bash
# en n8n-platform
docker compose exec airflow-scheduler bash -c "cd /usr/app/dbt_proyecto && dbt run --profiles-dir . && dbt test --profiles-dir ."
docker compose restart cube
```

La herramienta `consultar_modelo_estrella` de n8n usa el usuario de base de datos `sofia_lector`, que solo tiene permiso de lectura sobre el esquema `analitica`.
