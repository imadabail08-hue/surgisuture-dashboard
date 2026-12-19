import type { WorkflowId } from "@/store";

export type AbaNodeKind =
  | "webhook"
  | "function"
  | "set-field"
  | "action-node"
  | "http-request"
  | "if-else"
  | "log";

export interface AbaGraphNode {
  id: string;
  label: string;
  kind: AbaNodeKind;
  description: string;
  x: number;
  y: number;
  parameters: Record<string, unknown>;
}

export interface AbaGraphConnection {
  id: string;
  source: string;
  target: string;
  sourceHandle: string;
}

export interface AbaWorkflowGraph {
  id: WorkflowId;
  name: string;
  automationUrl: string;
  nodes: AbaGraphNode[];
  connections: AbaGraphConnection[];
}

export const ABAFUSION_GRAPHS: Record<WorkflowId, AbaWorkflowGraph> = {
  "01": {
    "id": "01",
    "name": "01 · Préparer - Session et contrôle perception",
    "automationUrl": "https://stg-orch.abafusion.ai/automation/6b1fcacd02ac664e3195017c",
    "nodes": [
      {
        "id": "fa09279d-2770-458e-8fd6-ae08adc5e0eb",
        "label": "Webhook Trigger",
        "kind": "webhook",
        "description": "Reçoit la demande d'ouverture d'une séquence de 3 points",
        "x": 185.0,
        "y": 174.0,
        "parameters": {
          "method": "post",
          "auth": {
            "type": "none"
          },
          "respondType": "immediate",
          "path": "/surgisuture-start",
          "responseBody": {
            "status": "accepted",
            "message": "Séquence en cours d'initialisation"
          }
        }
      },
      {
        "id": "d2e2b959-59c3-4d74-a087-0012f7011771",
        "label": "Créer run_id et 3 points",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 361.5,
        "y": 170.0,
        "parameters": {
          "code": "const entree = input ?? {};\nconst corps = entree.data ?? entree.body ?? entree;\n\nconst horodatage = new Date().toISOString().replace(/[:\\-T.Z]/g, '').slice(0, 14);\nconst suffixe = Math.random().toString(36).slice(2, 6);\nconst runId = `run-${horodatage}-${suffixe}`;\n\nreturn {\n  run_id: runId,\n  operateur: String(corps.operateur ?? 'hajar'),\n  date_debut: new Date().toISOString(),\n  parametres: { seuil_erreur_mm: 2, ecart_pas_max_mm: 1.5, nb_points: 3 },\n  stitches: [1, 2, 3].map(n => ({ stitch_id: n, statut: 'a_faire' })),\n  m03_payload: { run_id: runId, stitch_id: 1 }\n};"
        }
      },
      {
        "id": "4d42c42c-644f-43bd-b058-969828677b4b",
        "label": "Fixer statut",
        "kind": "set-field",
        "description": "Write value at a path, with optional merge mode.",
        "x": 587.5,
        "y": 174.0,
        "parameters": {
          "mode": "set",
          "path": "/statut",
          "value": "en_cours"
        }
      },
      {
        "id": "95778e54-f18b-41d9-961e-0c2289412c3e",
        "label": "Écrire dans runs",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 744.5,
        "y": 181.0,
        "parameters": {
          "operation": "Append data to table",
          "baseId": "appgJ0a8Ry22fWdhA",
          "apiKey": "*** (Token Airtable configuré)",
          "tableName": "runs",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Fixer statut",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "operateur",
              "fieldValue": {
                "$expr": "output",
                "node": "Créer run_id et 3 points",
                "outputId": "success",
                "path": "operateur"
              }
            },
            {
              "fieldName": "statut",
              "fieldValue": "en_cours"
            }
          ]
        }
      },
      {
        "id": "8e32234a-5c91-45c5-ba37-b4c718c01905",
        "label": "Annonce",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 917.5,
        "y": 182.0,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "url": "https://desktop-d3h1t1j.taila3e056.ts.net/suture/announce",
          "bodyType": "json",
          "body": {
            "$expr": "output",
            "node": "Créer run_id et 3 points",
            "outputId": "success"
          }
        }
      },
      {
        "id": "c1ac2bc3-9955-41d6-add6-f8dc06432a51",
        "label": "Log",
        "kind": "log",
        "description": "Logs the input data to the console.",
        "x": 166.8,
        "y": 371.0,
        "parameters": {}
      },
      {
        "id": "78b618f6-5757-470a-a653-6374c5df1c69",
        "label": "Lire observation",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1081.7,
        "y": 182.6,
        "parameters": {
          "method": "GET",
          "authType": "none",
          "responseType": "json",
          "url": "https://desktop-d3h1t1j.taila3e056.ts.net/suture/observation?stitch_id=1"
        }
      },
      {
        "id": "eb6bf3bc-634e-43ef-ae20-6bf64d4655e2",
        "label": "Contrôler qualité",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 1230.7,
        "y": 176.0,
        "parameters": {
          "code": "const brut = input ?? {};\nconst obs = brut.data ?? brut.body ?? brut;\n\nconst AGE_MAX_S = 31536000; // TEST : remettre 2 après les essais\nconst motifs = [];\n\nconst t = Date.parse(obs.timestamp);\nconst age_s = Number.isNaN(t) ? null : (Date.now() - t) / 1000;\n\nif (age_s === null) motifs.push('horodatage_absent');\nelse if (age_s > AGE_MAX_S) motifs.push('image_perimee');\nif (obs.stream_ok === false) motifs.push('flux_perdu');\nif (!obs.image_ref) motifs.push('image_absente');\nif (!obs.edges || obs.edges.A !== true) motifs.push('bord_A_manquant');\nif (!obs.edges || obs.edges.B !== true) motifs.push('bord_B_manquant');\nif (!obs.calibration_id) motifs.push('calibration_absente');\n\nconst runId = String(obs.run_id ?? '');\nconst sid = Number(obs.stitch_id ?? 1);\n\nreturn {\n  run_id: runId,\n  stitch_id: sid,\n  valide: motifs.length === 0,\n  motif_texte: motifs.length ? motifs.join(', ') : 'aucun',\n  age_image_s: age_s,\n  image_ref: String(obs.image_ref || 'frame-obs-1'),\n  calibration_id: String(obs.calibration_id || 'calib-default'),\n  source: String(obs.source || 'simulation'),\n  timestamp_image: String(obs.timestamp || new Date().toISOString()),\n  incident_id: `${runId || 'run'}-${sid}-${Date.now()}`,\n  horodatage: new Date().toISOString(),\n  m03_payload: { run_id: runId, stitch_id: sid }\n};"
        }
      },
      {
        "id": "7b612dfe-eb87-45ef-960e-43dd2a0f1ed0",
        "label": "Observation valide ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 1369.2,
        "y": 170.3,
        "parameters": {
          "condition": "input.valide === true"
        }
      },
      {
        "id": "5ccc0d33-2d89-4c65-8afb-27bd48835bb7",
        "label": "Enregistrer observation",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1514.3,
        "y": 170.3,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "observations",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "image_ref",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "image_ref"
              }
            },
            {
              "fieldName": "calibration_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "calibration_id"
              }
            },
            {
              "fieldName": "source",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "source"
              }
            },
            {
              "fieldName": "timestamp_image",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "timestamp_image"
              }
            }
          ]
        }
      },
      {
        "id": "687beaf3-fb73-41a6-9a39-4ac6c36eeeb8",
        "label": "Signaler incident",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1527.6,
        "y": 314.5,
        "parameters": {
          "operation": "Append data to table",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "tableName": "incidents",
          "recordData": [
            {
              "fieldName": "incident_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "incident_id"
              }
            },
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "type",
              "fieldValue": "perception"
            },
            {
              "fieldName": "gravite",
              "fieldValue": "avertissement"
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler qualité",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "fzl14k0a2qdrjjq0j99ei0m6",
        "label": "Lancer M03 (01->02)",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1798.4,
        "y": 306.8,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "url": "https://stg-orch-api.abafusion.ai/webhook/webhook-ba5733ac-a84e-456a-9fa1-035e26fe7d8a/m03-cibles",
          "bodyType": "json",
          "body": {
            "$expr": "output",
            "node": "Contrôler qualité",
            "outputId": "success",
            "path": "m03_payload"
          }
        }
      }
    ],
    "connections": [
      {
        "id": "xy-edge__fa09279d-2770-458e-8fd6-ae08adc5e0ebsuccess-d2e2b959-59c3-4d74-a087-0012f7011771input",
        "source": "fa09279d-2770-458e-8fd6-ae08adc5e0eb",
        "target": "d2e2b959-59c3-4d74-a087-0012f7011771",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__d2e2b959-59c3-4d74-a087-0012f7011771success-4d42c42c-644f-43bd-b058-969828677b4binput",
        "source": "d2e2b959-59c3-4d74-a087-0012f7011771",
        "target": "4d42c42c-644f-43bd-b058-969828677b4b",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__4d42c42c-644f-43bd-b058-969828677b4bsuccess-95778e54-f18b-41d9-961e-0c2289412c3einput",
        "source": "4d42c42c-644f-43bd-b058-969828677b4b",
        "target": "95778e54-f18b-41d9-961e-0c2289412c3e",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__95778e54-f18b-41d9-961e-0c2289412c3esuccess-8e32234a-5c91-45c5-ba37-b4c718c01905input",
        "source": "95778e54-f18b-41d9-961e-0c2289412c3e",
        "target": "8e32234a-5c91-45c5-ba37-b4c718c01905",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__fa09279d-2770-458e-8fd6-ae08adc5e0ebsuccess-c1ac2bc3-9955-41d6-add6-f8dc06432a51input",
        "source": "fa09279d-2770-458e-8fd6-ae08adc5e0eb",
        "target": "c1ac2bc3-9955-41d6-add6-f8dc06432a51",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__8e32234a-5c91-45c5-ba37-b4c718c01905success-78b618f6-5757-470a-a653-6374c5df1c69input",
        "source": "8e32234a-5c91-45c5-ba37-b4c718c01905",
        "target": "78b618f6-5757-470a-a653-6374c5df1c69",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__78b618f6-5757-470a-a653-6374c5df1c69success-eb6bf3bc-634e-43ef-ae20-6bf64d4655e2input",
        "source": "78b618f6-5757-470a-a653-6374c5df1c69",
        "target": "eb6bf3bc-634e-43ef-ae20-6bf64d4655e2",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__eb6bf3bc-634e-43ef-ae20-6bf64d4655e2success-7b612dfe-eb87-45ef-960e-43dd2a0f1ed0input",
        "source": "eb6bf3bc-634e-43ef-ae20-6bf64d4655e2",
        "target": "7b612dfe-eb87-45ef-960e-43dd2a0f1ed0",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__7b612dfe-eb87-45ef-960e-43dd2a0f1ed0true-5ccc0d33-2d89-4c65-8afb-27bd48835bb7input",
        "source": "7b612dfe-eb87-45ef-960e-43dd2a0f1ed0",
        "target": "5ccc0d33-2d89-4c65-8afb-27bd48835bb7",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__7b612dfe-eb87-45ef-960e-43dd2a0f1ed0false-687beaf3-fb73-41a6-9a39-4ac6c36eeeb8input",
        "source": "7b612dfe-eb87-45ef-960e-43dd2a0f1ed0",
        "target": "687beaf3-fb73-41a6-9a39-4ac6c36eeeb8",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__5ccc0d33-2d89-4c65-8afb-27bd48835bb7success-fzl14k0a2qdrjjq0j99ei0m6input",
        "source": "5ccc0d33-2d89-4c65-8afb-27bd48835bb7",
        "target": "fzl14k0a2qdrjjq0j99ei0m6",
        "sourceHandle": "success"
      }
    ]
  },
  "02": {
    "id": "02",
    "name": "02 · Autoriser - Validation des cibles et accord opérateur",
    "automationUrl": "https://stg-orch.abafusion.ai/automation/6b1fcad502ac664e3195017e",
    "nodes": [
      {
        "id": "55ceddb8-14cc-4f16-a45c-956835af6e63",
        "label": "Recevoir le point",
        "kind": "webhook",
        "description": "Triggers workflow on incoming HTTP requests",
        "x": 130.0,
        "y": 260.0,
        "parameters": {
          "method": "post",
          "auth": {
            "type": "none"
          },
          "respondType": "immediate",
          "path": "/m03-cibles",
          "responseBody": {
            "status": "accepted",
            "module": "M03"
          }
        }
      },
      {
        "id": "7ea4adc9-d405-4bb8-b4f2-577e93ba1301",
        "label": "Lire cibles",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 380.5,
        "y": 261.0,
        "parameters": {
          "method": "GET",
          "authType": "none",
          "responseType": "json",
          "url": {
            "$expr": "output",
            "node": "Préparer URL cibles",
            "outputId": "success",
            "path": "targets_url"
          }
        }
      },
      {
        "id": "807b0ab5-1b74-42c3-8e8e-e7f2c790ef29",
        "label": "Contrôler cible",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 526.8,
        "y": 258.5,
        "parameters": {
          "code": "const brut = input ?? {};\nconst c = brut.data ?? brut.body ?? brut;\n\nconst ECART_PAS_MAX_MM = 1.5; // A-03\nconst MARGE_MIN_MM = 1;       // PROVISOIRE : à fixer en équipe\nconst motifs = [];\n\nconst e = c.pair && c.pair.entry;\nconst s = c.pair && c.pair.exit;\nconst okCoord = (p) => p && Number.isFinite(p.x_m) && Number.isFinite(p.y_m);\n\nif (!okCoord(e) || !okCoord(s)) motifs.push('paire_absente');\nif (c.visible !== true) motifs.push('cible_non_visible');\nif (c.calibrated !== true) motifs.push('non_calibree');\nif (c.accessible !== true) motifs.push('inaccessible');\nif (!Number.isFinite(c.spacing_error_mm) || c.spacing_error_mm > ECART_PAS_MAX_MM) motifs.push('espacement_invalide');\nif (!Number.isFinite(c.margin_to_edge_mm) || c.margin_to_edge_mm < MARGE_MIN_MM) motifs.push('marge_insuffisante');\nif (c.in_sutured_zone === true) motifs.push('zone_deja_suturee');\n\nconst runId = String(c.run_id ?? '');\nconst sid = Number(c.stitch_id ?? 1);\n\nreturn {\n  run_id: runId,\n  stitch_id: sid,\n  statut: 'cible_validee',\n  valide: motifs.length === 0,\n  motif_texte: motifs.length ? motifs.join(', ') : 'aucun',\n  cibles_json: JSON.stringify(c.pair ?? null),\n  spacing_error_mm: c.spacing_error_mm ?? null,\n  margin_to_edge_mm: c.margin_to_edge_mm ?? null,\n  incident_id: `${runId || 'run'}-${sid}-${Date.now()}`,\n  horodatage: new Date().toISOString()\n};"
        }
      },
      {
        "id": "1eeadcce-e5ec-42be-bb08-de663369546c",
        "label": "Cible valide ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 698.8,
        "y": 252.5,
        "parameters": {
          "condition": "input.valide === true"
        }
      },
      {
        "id": "76370fb8-994b-4159-bd21-6ddc48c70220",
        "label": "Enregistrer cibles",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 859.8,
        "y": 255.5,
        "parameters": {
          "operation": "Append data to table",
          "baseId": "appgJ0a8Ry22fWdhA",
          "apiKey": "*** (Token Airtable configuré)",
          "tableName": "stitches",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler cible",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "statut",
              "fieldValue": "cible_validee"
            },
            {
              "fieldName": "cibles_json",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler cible",
                "outputId": "success",
                "path": "cibles_json"
              }
            }
          ]
        }
      },
      {
        "id": "8d92e575-51ca-4f4a-bbdb-22d5112fbd03",
        "label": "Signaler incident",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 871.4,
        "y": 372.8,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "incidents",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "recordData": [
            {
              "fieldName": "incident_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler cible",
                "outputId": "success",
                "path": "incident_id"
              }
            },
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler cible",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "type",
              "fieldValue": "cible"
            },
            {
              "fieldName": "gravite",
              "fieldValue": "avertissement"
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler cible",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler cible",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "ae749314-5329-4d4a-9c2b-46a2bde58664",
        "label": "Log",
        "kind": "log",
        "description": "Logs the input data to the console.",
        "x": 122.4,
        "y": 490.8,
        "parameters": {}
      },
      {
        "id": "3b506f15-367c-4ecc-835d-6592a6394542",
        "label": "Préparer demande",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 1046.4,
        "y": 252.8,
        "parameters": {
          "code": "const e = input ?? {};\nconst b = e.data ?? e.body ?? e;\n\nconst DELAI_S = 120; // PROVISOIRE : delai_autorisation_s à fixer en équipe\nconst maintenant = new Date();\nconst expire = new Date(maintenant.getTime() + DELAI_S * 1000);\nconst runId = String(b.run_id ?? '');\nconst sid = Number(b.stitch_id ?? 1);\nconst authKey = `${runId}-${sid}-demande`;\nconst expireIso = expire.toISOString();\nconst ciblesRaw = b.cibles_json ?? b.cibles ?? null;\nconst ciblesStr = typeof ciblesRaw === 'string' ? ciblesRaw : JSON.stringify(ciblesRaw);\n\nreturn {\n  run_id: runId,\n  stitch_id: sid,\n  cibles: ciblesStr,\n  auth_key: authKey,\n  decision: 'en_attente',\n  horodatage: maintenant.toISOString(),\n  expire_a: expireIso,\n  present_payload: {\n    run_id: runId,\n    stitch_id: sid,\n    auth_key: authKey,\n    cibles: ciblesRaw,\n    expire_a: expireIso,\n    repondre_a: 'https://stg-orch-api.abafusion.ai/webhook/webhook-b4c0d872-c988-4453-92a4-7dc6aaea622b/m04-decision'\n  }\n};"
        }
      },
      {
        "id": "4eaa1584-f82a-4d97-a06a-770e292c29c9",
        "label": "Enregistrer demande",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1182.4,
        "y": 252.8,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "authorizations",
          "baseId": "appgJ0a8Ry22fWdhA",
          "apiKey": "*** (Token Airtable configuré)",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Préparer demande",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "auth_key",
              "fieldValue": {
                "$expr": "output",
                "node": "Préparer demande",
                "outputId": "success",
                "path": "auth_key"
              }
            },
            {
              "fieldName": "decision",
              "fieldValue": {
                "$expr": "output",
                "node": "Préparer demande",
                "outputId": "success",
                "path": "decision"
              }
            },
            {
              "fieldName": "cibles",
              "fieldValue": {
                "$expr": "output",
                "node": "Préparer demande",
                "outputId": "success",
                "path": "cibles"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Préparer demande",
                "outputId": "success",
                "path": "horodatage"
              }
            },
            {
              "fieldName": "expire_a",
              "fieldValue": {
                "$expr": "output",
                "node": "Préparer demande",
                "outputId": "success",
                "path": "expire_a"
              }
            }
          ]
        }
      },
      {
        "id": "4fd44c68-2ff0-4f38-8075-7506a0d7fe13",
        "label": "Présenter à l'opérateur",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1329.4,
        "y": 233.8,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "bodyType": "json",
          "url": "https://desktop-d3h1t1j.taila3e056.ts.net/suture/present_operator",
          "body": {
            "$expr": "output",
            "node": "Préparer demande",
            "outputId": "success",
            "path": "present_payload"
          }
        }
      },
      {
        "id": "59fd03b4-f41b-4d5b-8657-681c10269fe1",
        "label": "Début décision",
        "kind": "webhook",
        "description": "Triggers workflow on incoming HTTP requests",
        "x": 135.4,
        "y": 620.8,
        "parameters": {
          "method": "post",
          "auth": {
            "type": "none"
          },
          "respondType": "immediate",
          "path": "/m04-decision",
          "responseBody": {
            "status": "received",
            "module": "M04b"
          }
        }
      },
      {
        "id": "735742cb-4372-4b7b-84ab-9cd191c40aa9",
        "label": "Contrôler décision",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 319.4,
        "y": 614.8,
        "parameters": {
          "code": "const e = input ?? {};\nconst b = e.data ?? e.body ?? e;\n\nlet decision = String(b.decision ?? '').toLowerCase();\nconst motifs = [];\n\nif (!b.run_id || b.stitch_id === undefined || b.stitch_id === null) motifs.push('identifiants_absents');\nif (!b.operateur) motifs.push('operateur_absent');\nif (!['autorise', 'refuse'].includes(decision)) motifs.push('decision_invalide');\n\nconst expire = Date.parse(b.expire_a);\nif (Number.isNaN(expire)) motifs.push('expiration_absente');\nelse if (Date.now() > expire) { decision = 'delai_depasse'; motifs.push('delai_depasse'); }\n\nconst autorise = decision === 'autorise' && motifs.length === 0;\n\nlet type_incident = null;\nif (!autorise) {\n  if (decision === 'refuse') type_incident = 'refus_operateur';\n  else if (decision === 'delai_depasse') type_incident = 'delai_depasse';\n  else type_incident = 'decision_invalide';\n}\n\nconst runId = String(b.run_id ?? '');\nconst sid = Number(b.stitch_id ?? 1);\nconst motifTexte = motifs.length ? motifs.join(', ') : 'aucun';\n\nreturn {\n  run_id: runId || 'run-auto',\n  stitch_id: sid,\n  operateur: String(b.operateur || 'operateur'),\n  autorise,\n  decision_finale: autorise ? 'autorise' : (decision === 'refuse' ? 'refuse' : decision),\n  type_incident: String(type_incident || 'aucun'),\n  motif_texte: motifTexte,\n  auth_key: `${runId}-${sid}-decision`,\n  horodatage: new Date().toISOString(),\n  exec_payload: { run_id: runId, stitch_id: sid },\n  m07_payload: {\n    run_id: runId,\n    stitch_id: sid,\n    type: type_incident ?? 'refus_operateur',\n    motif: motifs.join(', ') || 'Refus operateur'\n  }\n};"
        }
      },
      {
        "id": "0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2",
        "label": "Autorisé ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 530.4,
        "y": 616.8,
        "parameters": {
          "condition": "input.autorise === true"
        }
      },
      {
        "id": "e3d2ea49-71ca-4707-9cfd-5c197a38bc73",
        "label": "Journaliser autorisation",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 776.1,
        "y": 604.9,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "authorizations",
          "baseId": "appgJ0a8Ry22fWdhA",
          "apiKey": "*** (Token Airtable configuré)",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "auth_key",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "auth_key"
              }
            },
            {
              "fieldName": "decision",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "decision_finale"
              }
            },
            {
              "fieldName": "decision_finale",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "decision_finale"
              }
            },
            {
              "fieldName": "operateur",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "operateur"
              }
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "71cb9a80-d95b-4e1c-b79f-0deda2dc9ca0",
        "label": "Lancer l'exécution",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 997.7,
        "y": 633.6,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "url": "https://stg-orch-api.abafusion.ai/webhook/webhook-2f789bce-1de3-4932-8b13-b821a114126e/m05-execution",
          "bodyType": "json",
          "body": {
            "$expr": "output",
            "node": "Contrôler décision",
            "outputId": "success",
            "path": "exec_payload"
          }
        }
      },
      {
        "id": "549fdbec-ccb0-40bd-8281-0944d75689b0",
        "label": "Journaliser refus",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 855.4,
        "y": 744.8,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "authorizations",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "auth_key",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "auth_key"
              }
            },
            {
              "fieldName": "decision",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "decision_finale"
              }
            },
            {
              "fieldName": "decision_finale",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "decision_finale"
              }
            },
            {
              "fieldName": "operateur",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "operateur"
              }
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler décision",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "b0f20a01-c204-41b1-b05c-af4854bb81d5",
        "label": "Signaler l'incident",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1013.4,
        "y": 736.8,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "url": "https://stg-orch-api.abafusion.ai/webhook/webhook-a15e1011-af62-4179-b97c-0283c2460386/m07-incidents",
          "bodyType": "json",
          "body": {
            "$expr": "output",
            "node": "Contrôler décision",
            "outputId": "success",
            "path": "m07_payload"
          }
        }
      },
      {
        "id": "66d35d82-fa5d-4df4-9366-f203ffc8b9a9",
        "label": "Log1",
        "kind": "log",
        "description": "Logs the input data to the console.",
        "x": 186.4,
        "y": 779.8,
        "parameters": {}
      },
      {
        "id": "f12d4b0a-7e31-4c9a-9a11-000000000201",
        "label": "Préparer URL cibles",
        "kind": "function",
        "description": "Prépare l'URL dynamique /suture/targets?stitch_id=N.",
        "x": 240.0,
        "y": 261.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst b = e.data ?? e.body ?? e;\nconst sid = Number(b.stitch_id ?? 1);\nreturn {\n  run_id: String(b.run_id ?? ''),\n  stitch_id: sid,\n  targets_url: `https://desktop-d3h1t1j.taila3e056.ts.net/suture/targets?stitch_id=${sid}`\n};"
        }
      }
    ],
    "connections": [
      {
        "id": "xy-edge__55ceddb8-14cc-4f16-a45c-956835af6e63success-f12d4b0a-7e31-4c9a-9a11-000000000201input",
        "source": "55ceddb8-14cc-4f16-a45c-956835af6e63",
        "target": "f12d4b0a-7e31-4c9a-9a11-000000000201",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__f12d4b0a-7e31-4c9a-9a11-000000000201success-7ea4adc9-d405-4bb8-b4f2-577e93ba1301input",
        "source": "f12d4b0a-7e31-4c9a-9a11-000000000201",
        "target": "7ea4adc9-d405-4bb8-b4f2-577e93ba1301",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__7ea4adc9-d405-4bb8-b4f2-577e93ba1301success-807b0ab5-1b74-42c3-8e8e-e7f2c790ef29input",
        "source": "7ea4adc9-d405-4bb8-b4f2-577e93ba1301",
        "target": "807b0ab5-1b74-42c3-8e8e-e7f2c790ef29",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__1eeadcce-e5ec-42be-bb08-de663369546cfalse-8d92e575-51ca-4f4a-bbdb-22d5112fbd03input",
        "source": "1eeadcce-e5ec-42be-bb08-de663369546c",
        "target": "8d92e575-51ca-4f4a-bbdb-22d5112fbd03",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__55ceddb8-14cc-4f16-a45c-956835af6e63success-ae749314-5329-4d4a-9c2b-46a2bde58664input",
        "source": "55ceddb8-14cc-4f16-a45c-956835af6e63",
        "target": "ae749314-5329-4d4a-9c2b-46a2bde58664",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__1eeadcce-e5ec-42be-bb08-de663369546ctrue-76370fb8-994b-4159-bd21-6ddc48c70220input",
        "source": "1eeadcce-e5ec-42be-bb08-de663369546c",
        "target": "76370fb8-994b-4159-bd21-6ddc48c70220",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__807b0ab5-1b74-42c3-8e8e-e7f2c790ef29success-1eeadcce-e5ec-42be-bb08-de663369546cinput",
        "source": "807b0ab5-1b74-42c3-8e8e-e7f2c790ef29",
        "target": "1eeadcce-e5ec-42be-bb08-de663369546c",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__1eeadcce-e5ec-42be-bb08-de663369546ctrue-3b506f15-367c-4ecc-835d-6592a6394542input",
        "source": "1eeadcce-e5ec-42be-bb08-de663369546c",
        "target": "3b506f15-367c-4ecc-835d-6592a6394542",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__3b506f15-367c-4ecc-835d-6592a6394542success-4eaa1584-f82a-4d97-a06a-770e292c29c9input",
        "source": "3b506f15-367c-4ecc-835d-6592a6394542",
        "target": "4eaa1584-f82a-4d97-a06a-770e292c29c9",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__4eaa1584-f82a-4d97-a06a-770e292c29c9success-4fd44c68-2ff0-4f38-8075-7506a0d7fe13input",
        "source": "4eaa1584-f82a-4d97-a06a-770e292c29c9",
        "target": "4fd44c68-2ff0-4f38-8075-7506a0d7fe13",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__59fd03b4-f41b-4d5b-8657-681c10269fe1success-735742cb-4372-4b7b-84ab-9cd191c40aa9input",
        "source": "59fd03b4-f41b-4d5b-8657-681c10269fe1",
        "target": "735742cb-4372-4b7b-84ab-9cd191c40aa9",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__735742cb-4372-4b7b-84ab-9cd191c40aa9success-0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2input",
        "source": "735742cb-4372-4b7b-84ab-9cd191c40aa9",
        "target": "0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2true-e3d2ea49-71ca-4707-9cfd-5c197a38bc73input",
        "source": "0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2",
        "target": "e3d2ea49-71ca-4707-9cfd-5c197a38bc73",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__e3d2ea49-71ca-4707-9cfd-5c197a38bc73success-71cb9a80-d95b-4e1c-b79f-0deda2dc9ca0input",
        "source": "e3d2ea49-71ca-4707-9cfd-5c197a38bc73",
        "target": "71cb9a80-d95b-4e1c-b79f-0deda2dc9ca0",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__549fdbec-ccb0-40bd-8281-0944d75689b0success-b0f20a01-c204-41b1-b05c-af4854bb81d5input",
        "source": "549fdbec-ccb0-40bd-8281-0944d75689b0",
        "target": "b0f20a01-c204-41b1-b05c-af4854bb81d5",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__59fd03b4-f41b-4d5b-8657-681c10269fe1success-66d35d82-fa5d-4df4-9366-f203ffc8b9a9input",
        "source": "59fd03b4-f41b-4d5b-8657-681c10269fe1",
        "target": "66d35d82-fa5d-4df4-9366-f203ffc8b9a9",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2false-549fdbec-ccb0-40bd-8281-0944d75689b0input",
        "source": "0abc6f65-0a25-48d5-8ac1-c9d44f68a6e2",
        "target": "549fdbec-ccb0-40bd-8281-0944d75689b0",
        "sourceHandle": "false"
      }
    ]
  },
  "03": {
    "id": "03",
    "name": "03. Superviser - Exécution et réobservation",
    "automationUrl": "https://stg-orch.abafusion.ai/automation/6b1fcadf02ac664e3195017f",
    "nodes": [
      {
        "id": "28a11304-96a1-4b27-a212-6e267851b524",
        "label": "Début exécution",
        "kind": "webhook",
        "description": "Triggers workflow on incoming HTTP requests",
        "x": 70.0,
        "y": 239.0,
        "parameters": {
          "method": "post",
          "auth": {
            "type": "none"
          },
          "respondType": "immediate",
          "path": "/m05-execution",
          "responseBody": {
            "status": "accepted",
            "module": "M05"
          },
          "responseCode": 200
        }
      },
      {
        "id": "7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35f",
        "label": "Chercher point terminé",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 237.5,
        "y": 236.0,
        "parameters": {
          "operation": "List data from table",
          "tableName": "stitches",
          "baseId": "appgJ0a8Ry22fWdhA",
          "apiKey": "*** (Token Airtable configuré)"
        }
      },
      {
        "id": "a46d944a-619d-4ce9-b4df-817357b9e11c",
        "label": "Contrôler doublon",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 394.5,
        "y": 232.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst liste = e.records ?? e.data?.records ?? (Array.isArray(e) ? e : []);\nlet curRun = e.run_id ?? null;\nlet curStitch = e.stitch_id ?? null;\ntry {\n  if (!curRun && typeof outputs !== 'undefined' && outputs['Début exécution']) {\n    const o = outputs['Début exécution'].success ?? outputs['Début exécution'];\n    const b = o?.body ?? o?.json ?? o ?? {};\n    curRun = b.run_id ?? curRun;\n    curStitch = b.stitch_id ?? curStitch;\n  }\n} catch (_) {}\nconst deja = (curRun && curStitch !== null && curStitch !== undefined)\n  ? liste.some(r => {\n      const f = r.fields ?? r;\n      return String(f.statut ?? '').toLowerCase() === 'termine'\n        && String(f.run_id ?? '') === String(curRun)\n        && String(f.stitch_id ?? '') === String(curStitch);\n    })\n  : false;\n\nreturn { deja_termine: deja, run_id: curRun, stitch_id: curStitch };"
        }
      },
      {
        "id": "9928ad95-3cf6-4f26-bf9d-986d895cbd73",
        "label": "Déjà terminé ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 530.5,
        "y": 229.0,
        "parameters": {
          "condition": "input.deja_termine === true"
        }
      },
      {
        "id": "7970fce6-bf78-4fb1-856e-1cd519be3466",
        "label": "Exécuter point",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 680.5,
        "y": 224.0,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "bodyType": "json",
          "url": "https://desktop-d3h1t1j.taila3e056.ts.net/suture/execute_stitch",
          "timeoutMs": 60000,
          "body": {
            "$expr": "output",
            "node": "Début exécution",
            "outputId": "success",
            "path": "body"
          }
        }
      },
      {
        "id": "725c93a3-dcd6-4f38-a36f-edf91eaa2e5e",
        "label": "Évaluer résultat",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 830.5,
        "y": 224.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst r = e.data ?? e.body ?? e;\n\nconst motifs = [];\nconst statut = String(r.statut ?? '').toLowerCase();\nconst collision = r.collision === true;\nconst arretOk = r.arret_confirme === true;\n\nif (!['termine', 'echec', 'annule'].includes(statut)) motifs.push('statut_inconnu');\nif (statut === 'echec') motifs.push('echec_execution');\nif (statut === 'annule') motifs.push('annulation');\nif (collision) motifs.push('collision');\nif ((statut === 'annule' || collision) && !arretOk) motifs.push('arret_non_confirme');\n\nconst termine = statut === 'termine' && !collision;\n\nlet type_incident = null;\nif (!termine) {\n  if (motifs.includes('arret_non_confirme')) type_incident = 'arret_non_confirme';\n  else if (collision) type_incident = 'collision';\n  else if (statut === 'annule') type_incident = 'annulation';\n  else if (statut === 'echec') type_incident = 'echec';\n  else type_incident = 'statut_inconnu';\n}\n\nconst critique = motifs.includes('collision') || motifs.includes('arret_non_confirme');\nconst runId = String(r.run_id ?? '');\nconst sid = Number(r.stitch_id ?? 1);\nconst gravite = critique ? 'critique' : 'avertissement';\nconst motifTexte = motifs.length ? motifs.join(', ') : 'aucun';\n\nreturn {\n  run_id: runId,\n  stitch_id: sid,\n  termine,\n  statut,\n  type_incident: String(type_incident ?? 'echec'),\n  gravite,\n  motif_texte: motifTexte,\n  erreur_cible_mm: r.erreur_cible_mm ?? null,\n  erreur_passage_mm: r.erreur_passage_mm ?? null,\n  duree_s: r.duree_s ?? null,\n  ouverture_avant_mm: r.opening_before_mm ?? null,\n  resultat_json: JSON.stringify(r),\n  incident_id: `${runId || 'run'}-${sid}-${Date.now()}`,\n  horodatage: new Date().toISOString(),\n  reobserve_url: `https://desktop-d3h1t1j.taila3e056.ts.net/suture/reobserve?stitch_id=${sid}`,\n  m07_payload: {\n    run_id: runId,\n    stitch_id: sid,\n    type: type_incident ?? 'echec',\n    gravite,\n    motif: motifTexte || 'Incident execution'\n  }\n};"
        }
      },
      {
        "id": "fc4458f1-4798-4191-9c95-a79edbb604e7",
        "label": "Point terminé ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 969.5,
        "y": 225.0,
        "parameters": {
          "condition": "input.termine === true"
        }
      },
      {
        "id": "b999a920-8b94-4194-8772-0fbd441ea34b",
        "label": "Enregistrer résultat",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1108.5,
        "y": 221.0,
        "parameters": {
          "operation": "Append data to table",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "tableName": "stitches",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "statut",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "statut"
              }
            },
            {
              "fieldName": "resultat_json",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "resultat_json"
              }
            }
          ]
        }
      },
      {
        "id": "19d8cb37-9361-40cb-b71b-7537daac7822",
        "label": "Signaler incident",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1115.5,
        "y": 359.0,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "incidents",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "recordData": [
            {
              "fieldName": "incident_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "incident_id"
              }
            },
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "type",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "type_incident"
              }
            },
            {
              "fieldName": "gravite",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "gravite"
              }
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Évaluer résultat",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "0aa96924-116f-486c-8294-80f6c002c317",
        "label": "Appeler M07",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1263.5,
        "y": 355.0,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "bodyType": "json",
          "url": "https://stg-orch-api.abafusion.ai/webhook/webhook-a15e1011-af62-4179-b97c-0283c2460386/m07-incidents",
          "body": {
            "$expr": "output",
            "node": "Évaluer résultat",
            "outputId": "success",
            "path": "m07_payload"
          }
        }
      },
      {
        "id": "ec79aafa-e4e5-4759-9c4c-e85ac1a6f0d8",
        "label": "Log",
        "kind": "log",
        "description": "Logs the input data to the console.",
        "x": 68.2,
        "y": 447.6,
        "parameters": {}
      },
      {
        "id": "8179a1fc-5757-4b49-b917-9220c9e7b81c",
        "label": "Réobserver",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1263.5,
        "y": 220.3,
        "parameters": {
          "method": "GET",
          "authType": "none",
          "responseType": "json",
          "url": {
            "$expr": "output",
            "node": "Évaluer résultat",
            "outputId": "success",
            "path": "reobserve_url"
          }
        }
      },
      {
        "id": "6f6ec621-ec72-4c95-a0ce-0fbbc881c992",
        "label": "Contrôler réobservation",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 1409.3,
        "y": 216.3,
        "parameters": {
          "code": "const e = input ?? {};\nconst o = e.data ?? e.body ?? e;\n\nconst AGE_MAX_S = 31536000; // TEST : remettre 2 après les essais\nconst NB_POINTS = 3;\nconst motifs = [];\n\nconst t = Date.parse(o.timestamp);\nconst age_s = Number.isNaN(t) ? null : (Date.now() - t) / 1000;\n\nif (age_s === null) motifs.push('horodatage_absent');\nelse if (age_s > AGE_MAX_S) motifs.push('image_perimee');\nif (o.stream_ok === false) motifs.push('flux_perdu');\nif (!o.image_ref) motifs.push('image_absente');\nif (!o.edges || o.edges.A !== true) motifs.push('bord_A_manquant');\nif (!o.edges || o.edges.B !== true) motifs.push('bord_B_manquant');\nif (!o.calibration_id) motifs.push('calibration_absente');\n\nconst stitch = Number(o.stitch_id ?? 1);\nconst runId = String(o.run_id ?? '');\n\nreturn {\n  run_id: runId,\n  stitch_id: stitch,\n  statut: 'reobserve',\n  valide: motifs.length === 0,\n  motif_texte: motifs.length ? motifs.join(', ') : 'aucun',\n  ouverture_apres_mm: o.opening_after_mm ?? null,\n  image_ref: String(o.image_ref || 'frame-reobs-1'),\n  dernier_point: stitch >= NB_POINTS,\n  prochain_stitch_id: stitch + 1,\n  incident_id: `${runId || 'run'}-${stitch}-${Date.now()}`,\n  horodatage: new Date().toISOString(),\n  next_payload: { run_id: runId, stitch_id: stitch + 1 }\n};"
        }
      },
      {
        "id": "82ca15f3-a033-4402-b983-03232a4d2aa2",
        "label": "Réobservation valide ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 1540.3,
        "y": 219.3,
        "parameters": {
          "condition": "input.valide === true"
        }
      },
      {
        "id": "c4beec6a-bb13-4809-b3e1-24c698590157",
        "label": "Signaler incident réobs",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1674.3,
        "y": 341.4,
        "parameters": {
          "operation": "Append data to table",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "tableName": "incidents",
          "recordData": [
            {
              "fieldName": "incident_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler réobservation",
                "outputId": "success",
                "path": "incident_id"
              }
            },
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler réobservation",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "type",
              "fieldValue": "perception"
            },
            {
              "fieldName": "gravite",
              "fieldValue": "avertissement"
            },
            {
              "fieldName": "motif_texte",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler réobservation",
                "outputId": "success",
                "path": "motif_texte"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler réobservation",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "67efea9e-5b85-4e0d-a903-fa7f9d19c9d7",
        "label": "Enregistrer mesures",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 1700.9,
        "y": 188.7,
        "parameters": {
          "operation": "Append data to table",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "tableName": "stitches",
          "recordData": [
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler réobservation",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "statut",
              "fieldValue": "reobserve"
            },
            {
              "fieldName": "image_ref",
              "fieldValue": {
                "$expr": "output",
                "node": "Contrôler réobservation",
                "outputId": "success",
                "path": "image_ref"
              }
            }
          ]
        }
      },
      {
        "id": "3f13cc52-e1e6-491f-8989-41a5dd31f0ee",
        "label": "Dernier point ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 1839.8,
        "y": 181.9,
        "parameters": {
          "condition": "input.dernier_point === true"
        }
      },
      {
        "id": "5aaf184e-78e9-4611-90f3-00dd1002af1d",
        "label": "Point suivant",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 2002.4,
        "y": 333.6,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "bodyType": "json",
          "url": "https://stg-orch-api.abafusion.ai/webhook/webhook-ba5733ac-a84e-456a-9fa1-035e26fe7d8a/m03-cibles",
          "body": {
            "$expr": "output",
            "node": "Contrôler réobservation",
            "outputId": "success",
            "path": "next_payload"
          }
        }
      },
      {
        "id": "4d4d9a74-eded-4fd7-902f-9b28fdea058e",
        "label": "Lancer bilan",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 2024.0,
        "y": 159.2,
        "parameters": {
          "method": "GET",
          "authType": "none",
          "responseType": "json",
          "url": "https://stg-orch-api.abafusion.ai/webhook/webhook-dd9fe79c-3b60-4302-8506-4ffa2b6697d2/m08-bilan"
        }
      }
    ],
    "connections": [
      {
        "id": "xy-edge__28a11304-96a1-4b27-a212-6e267851b524success-7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35finput",
        "source": "28a11304-96a1-4b27-a212-6e267851b524",
        "target": "7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35f",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35fsuccess-a46d944a-619d-4ce9-b4df-817357b9e11cinput",
        "source": "7fa8b01e-9bd5-44ad-9c7f-8e2dd390d35f",
        "target": "a46d944a-619d-4ce9-b4df-817357b9e11c",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__a46d944a-619d-4ce9-b4df-817357b9e11csuccess-9928ad95-3cf6-4f26-bf9d-986d895cbd73input",
        "source": "a46d944a-619d-4ce9-b4df-817357b9e11c",
        "target": "9928ad95-3cf6-4f26-bf9d-986d895cbd73",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__9928ad95-3cf6-4f26-bf9d-986d895cbd73false-7970fce6-bf78-4fb1-856e-1cd519be3466input",
        "source": "9928ad95-3cf6-4f26-bf9d-986d895cbd73",
        "target": "7970fce6-bf78-4fb1-856e-1cd519be3466",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__7970fce6-bf78-4fb1-856e-1cd519be3466success-725c93a3-dcd6-4f38-a36f-edf91eaa2e5einput",
        "source": "7970fce6-bf78-4fb1-856e-1cd519be3466",
        "target": "725c93a3-dcd6-4f38-a36f-edf91eaa2e5e",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__725c93a3-dcd6-4f38-a36f-edf91eaa2e5esuccess-fc4458f1-4798-4191-9c95-a79edbb604e7input",
        "source": "725c93a3-dcd6-4f38-a36f-edf91eaa2e5e",
        "target": "fc4458f1-4798-4191-9c95-a79edbb604e7",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__fc4458f1-4798-4191-9c95-a79edbb604e7true-b999a920-8b94-4194-8772-0fbd441ea34binput",
        "source": "fc4458f1-4798-4191-9c95-a79edbb604e7",
        "target": "b999a920-8b94-4194-8772-0fbd441ea34b",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__fc4458f1-4798-4191-9c95-a79edbb604e7false-19d8cb37-9361-40cb-b71b-7537daac7822input",
        "source": "fc4458f1-4798-4191-9c95-a79edbb604e7",
        "target": "19d8cb37-9361-40cb-b71b-7537daac7822",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__19d8cb37-9361-40cb-b71b-7537daac7822success-0aa96924-116f-486c-8294-80f6c002c317input",
        "source": "19d8cb37-9361-40cb-b71b-7537daac7822",
        "target": "0aa96924-116f-486c-8294-80f6c002c317",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__28a11304-96a1-4b27-a212-6e267851b524success-ec79aafa-e4e5-4759-9c4c-e85ac1a6f0d8input",
        "source": "28a11304-96a1-4b27-a212-6e267851b524",
        "target": "ec79aafa-e4e5-4759-9c4c-e85ac1a6f0d8",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__b999a920-8b94-4194-8772-0fbd441ea34bsuccess-8179a1fc-5757-4b49-b917-9220c9e7b81cinput",
        "source": "b999a920-8b94-4194-8772-0fbd441ea34b",
        "target": "8179a1fc-5757-4b49-b917-9220c9e7b81c",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__8179a1fc-5757-4b49-b917-9220c9e7b81csuccess-6f6ec621-ec72-4c95-a0ce-0fbbc881c992input",
        "source": "8179a1fc-5757-4b49-b917-9220c9e7b81c",
        "target": "6f6ec621-ec72-4c95-a0ce-0fbbc881c992",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__6f6ec621-ec72-4c95-a0ce-0fbbc881c992success-82ca15f3-a033-4402-b983-03232a4d2aa2input",
        "source": "6f6ec621-ec72-4c95-a0ce-0fbbc881c992",
        "target": "82ca15f3-a033-4402-b983-03232a4d2aa2",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__82ca15f3-a033-4402-b983-03232a4d2aa2false-c4beec6a-bb13-4809-b3e1-24c698590157input",
        "source": "82ca15f3-a033-4402-b983-03232a4d2aa2",
        "target": "c4beec6a-bb13-4809-b3e1-24c698590157",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__82ca15f3-a033-4402-b983-03232a4d2aa2true-67efea9e-5b85-4e0d-a903-fa7f9d19c9d7input",
        "source": "82ca15f3-a033-4402-b983-03232a4d2aa2",
        "target": "67efea9e-5b85-4e0d-a903-fa7f9d19c9d7",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__3f13cc52-e1e6-491f-8989-41a5dd31f0eefalse-5aaf184e-78e9-4611-90f3-00dd1002af1dinput",
        "source": "3f13cc52-e1e6-491f-8989-41a5dd31f0ee",
        "target": "5aaf184e-78e9-4611-90f3-00dd1002af1d",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__3f13cc52-e1e6-491f-8989-41a5dd31f0eetrue-4d4d9a74-eded-4fd7-902f-9b28fdea058einput",
        "source": "3f13cc52-e1e6-491f-8989-41a5dd31f0ee",
        "target": "4d4d9a74-eded-4fd7-902f-9b28fdea058e",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__82ca15f3-a033-4402-b983-03232a4d2aa2true-3f13cc52-e1e6-491f-8989-41a5dd31f0eeinput",
        "source": "82ca15f3-a033-4402-b983-03232a4d2aa2",
        "target": "3f13cc52-e1e6-491f-8989-41a5dd31f0ee",
        "sourceHandle": "true"
      }
    ]
  },
  "04": {
    "id": "04",
    "name": "04 · Évaluer - Incidents et bilan",
    "automationUrl": "https://stg-orch.abafusion.ai/automation/6b1fcae602ac664e31950180",
    "nodes": [
      {
        "id": "96e0abaa-6f4a-4aec-9afd-08a49274b9a4",
        "label": "Début M07",
        "kind": "webhook",
        "description": "Triggers workflow on incoming HTTP requests",
        "x": 130.0,
        "y": 293.0,
        "parameters": {
          "method": "all",
          "auth": {
            "type": "none"
          },
          "respondType": "immediate",
          "path": "/m07-incidents",
          "responseBody": {
            "status": "accepted",
            "module": "M07"
          }
        }
      },
      {
        "id": "eaf98ab0-e9c2-4a88-a039-e84824f730b9",
        "label": "Classer incident",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 291.5,
        "y": 294.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst b = e.data ?? e.body ?? e;\n\nconst type = String(b.type ?? 'erreur').toLowerCase();\nconst CRITIQUES = ['collision', 'arret_non_confirme', 'erreur'];\nconst ARRET = ['collision', 'arret_non_confirme', 'annulation', 'echec', 'erreur'];\nconst ACTIONS = {\n  perception: 'Aucun nouveau passage. Vérifier la caméra et l\\'éclairage.',\n  cible: 'Aucun passage. Recalculer les cibles ou ajuster le support.',\n  refus_operateur: 'Point non autorisé. Reprendre si l\\'opérateur le décide.',\n  delai_depasse: 'Délai dépassé. Relancer la demande d\\'accord.',\n  decision_invalide: 'Décision illisible. Redemander l\\'accord.',\n  annulation: 'Annulation. Arrêt à confirmer avant toute reprise.',\n  echec: 'Echec d\\'exécution. Vérifier le bras et la scène.',\n  collision: 'Collision. Arrêt immédiat et contrôle de la scène.',\n  arret_non_confirme: 'Arrêt non confirmé. Intervention manuelle requise.',\n  erreur: 'Erreur imprévue. Arrêt et vérification.'\n};\nconst runId = String(b.run_id ?? '');\nconst sid = Number(b.stitch_id ?? 1);\n\nreturn {\n  incident_id: `${runId || 'run'}-${sid}-${Date.now()}-m07`,\n  run_id: runId,\n  stitch_id: sid,\n  type,\n  motif_texte: String(b.motif || 'incident'),\n  motif: String(b.motif || 'incident'),\n  gravite: (b.gravite === 'critique' || CRITIQUES.includes(type)) ? 'critique' : 'avertissement',\n  arret_necessaire: ARRET.includes(type),\n  action_conseillee: ACTIONS[type] ?? 'Vérifier le système avant toute reprise.',\n  horodatage: new Date().toISOString()\n};"
        }
      },
      {
        "id": "a0ca6a96-690d-44fc-a724-669a694fbfe5",
        "label": "Arrêt nécessaire ?",
        "kind": "if-else",
        "description": "Executes different branches based on a condition",
        "x": 442.5,
        "y": 294.0,
        "parameters": {
          "condition": "input.arret_necessaire === true"
        }
      },
      {
        "id": "5d44a375-9b72-4cd2-aa1c-0c488b03b662",
        "label": "Demander l'arrêt",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 580.5,
        "y": 293.0,
        "parameters": {
          "method": "GET",
          "authType": "none",
          "responseType": "json",
          "url": "https://desktop-d3h1t1j.taila3e056.ts.net/suture/stop_confirm"
        }
      },
      {
        "id": "28bba95a-2736-4b34-b29b-d0aaab10624b",
        "label": "Contrôler arrêt",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 738.5,
        "y": 290.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst r = e.data ?? e.body ?? e;\nlet orig = {};\ntry {\n  if (typeof outputs !== 'undefined' && outputs['Classer incident']) {\n    const o = outputs['Classer incident'].success ?? outputs['Classer incident'];\n    orig = (Array.isArray(o) ? (o[0]?.json ?? o[0]) : (o?.json ?? o?.data ?? o?.body ?? o)) ?? {};\n  }\n} catch (_) {}\n\nconst confirme = r.arret_confirme === true;\nlet type = String(r.type ?? orig.type ?? 'erreur').toLowerCase();\nlet gravite = (type === 'collision' || type === 'erreur') ? 'critique' : 'avertissement';\nlet action = 'Arrêt confirmé. Contrôler la scène avant toute reprise.';\n\nif (!confirme) {\n  type = 'arret_non_confirme';\n  gravite = 'critique';\n  action = 'Arrêt non confirmé. Intervention manuelle requise.';\n}\n\nconst runId = String(r.run_id ?? orig.run_id ?? '');\nconst sid = Number(r.stitch_id ?? orig.stitch_id ?? 1);\nreturn {\n  incident_id: `${runId || 'run'}-${sid}-${Date.now()}-m07`,\n  run_id: runId,\n  stitch_id: sid,\n  type, gravite,\n  motif: String(r.motif ?? orig.motif_texte ?? ''),\n  action_conseillee: action,\n  horodatage: new Date().toISOString(),\n  statut_alerte: confirme ? 'arret_confirme' : 'arret_non_confirme'\n};"
        }
      },
      {
        "id": "0667c020-eb54-4d8e-9b12-3af111bcc6f8",
        "label": "Finaliser sans arrêt",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 586.5,
        "y": 461.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst b = e.data ?? e.body ?? e;\nconst runId = String(b.run_id ?? '');\nconst sid = Number(b.stitch_id ?? 1);\n\nreturn {\n  incident_id: `${runId || 'run'}-${sid}-${Date.now()}-m07`,\n  run_id: runId,\n  stitch_id: sid,\n  type: String(b.type ?? 'erreur'),\n  gravite: String(b.gravite ?? 'avertissement'),\n  motif: String(b.motif_texte ?? ''),\n  action_conseillee: String(b.action_conseillee ?? ''),\n  horodatage: new Date().toISOString(),\n  statut_alerte: 'sans_arret'\n};"
        }
      },
      {
        "id": "0a5c0dd0-8589-4ee4-91c4-d7c00833639e",
        "label": "Écrire traitement",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 916.5,
        "y": 377.0,
        "parameters": {
          "operation": "Append data to table",
          "tableName": "incidents",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "recordData": [
            {
              "fieldName": "incident_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "incident_id"
              }
            },
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "type",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "type"
              }
            },
            {
              "fieldName": "gravite",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "gravite"
              }
            },
            {
              "fieldName": "motif",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "motif"
              }
            },
            {
              "fieldName": "action_conseillee",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "action_conseillee"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Classer incident",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      },
      {
        "id": "bd5b3db1-460c-430e-af2a-a9f032de41c1",
        "label": "Alerter",
        "kind": "http-request",
        "description": "Performs an HTTP request to a specified URL.",
        "x": 1078.5,
        "y": 376.0,
        "parameters": {
          "method": "POST",
          "authType": "none",
          "responseType": "json",
          "bodyType": "json",
          "url": "https://desktop-d3h1t1j.taila3e056.ts.net/api/webhooks/alerte",
          "body": {
            "$expr": "output",
            "node": "Classer incident",
            "outputId": "success"
          }
        }
      },
      {
        "id": "af9a56a4-6d45-4cad-9407-e0e8f6d7e1dc",
        "label": "Début M08",
        "kind": "webhook",
        "description": "Triggers workflow on incoming HTTP requests",
        "x": 148.5,
        "y": 657.0,
        "parameters": {
          "method": "all",
          "auth": {
            "type": "none"
          },
          "respondType": "immediate",
          "path": "/m08-bilan"
        }
      },
      {
        "id": "562ce14b-882f-4302-a312-d338d000e82b",
        "label": "Données de test",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 316.5,
        "y": 655.0,
        "parameters": {
          "code": "return {\n  run_id: 'run-test',\n  stitches: [\n    { stitch_id: '1', statut: 'termine', erreur_cible_mm: '1.2', erreur_passage_mm: '1.5', duree_s: '12.6', ouverture_avant_mm: '6.0' },\n    { stitch_id: '1', statut: 'reobserve', ouverture_apres_mm: '4.2' },\n    { stitch_id: '2', statut: 'termine', erreur_cible_mm: '1.0', erreur_passage_mm: '1.8', duree_s: '11.9', ouverture_avant_mm: '4.2' },\n    { stitch_id: '2', statut: 'reobserve', ouverture_apres_mm: '2.9' }\n  ],\n  authorizations: [\n    { stitch_id: '1', decision: 'autorise' },\n    { stitch_id: '2', decision: 'autorise' },\n    { stitch_id: '3', decision: 'refuse' }\n  ],\n  incidents: [\n    { incident_id: 'run-test-3-1', stitch_id: '3', type: 'refus_operateur', gravite: 'avertissement' },\n    { incident_id: 'run-test-3-1-m07', stitch_id: '3', type: 'refus_operateur', gravite: 'avertissement' }\n  ]\n};"
        }
      },
      {
        "id": "efadb155-6e11-483a-bb72-c57ef3902bba",
        "label": "Calculer indicateurs",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 493.5,
        "y": 663.0,
        "parameters": {
          "code": "const e = input ?? {};\nconst d = e.data ?? e.body ?? e;\n\nconst liste = (x) => (Array.isArray(x) ? x : (x?.records ?? [])).map(r => r.fields ?? r);\nconst stitches = liste(d.stitches), auths = liste(d.authorizations), incs = liste(d.incidents);\nconst run_id = String(d.run_id ?? stitches[0]?.run_id ?? auths[0]?.run_id ?? incs[0]?.run_id ?? 'run-test');\n\nconst NB_POINTS = 3, SEUIL_MM = 2; // cahier des charges (A-03)\nconst num = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v))) ? null : Number(v);\nconst med = (a) => {\n  const s = a.filter(x => x !== null).sort((x, y) => x - y);\n  if (!s.length) return null;\n  const m = Math.floor(s.length / 2);\n  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;\n};\nconst isTraitement = (x) => String(x.incident_id ?? '').endsWith('-m07');\n\nconst points = [];\nfor (let i = 1; i <= NB_POINTS; i++) {\n  const rows = stitches.filter(r => String(r.stitch_id) === String(i));\n  const res = rows.find(r => String(r.statut).toLowerCase() === 'termine');\n  const reo = rows.find(r => String(r.statut).toLowerCase() === 'reobserve');\n  const aut = auths.filter(a => String(a.stitch_id) === String(i) && String(a.decision).toLowerCase() !== 'en_attente').pop();\n  const inc = incs.filter(x => String(x.stitch_id) === String(i) && !isTraitement(x));\n  points.push({\n    stitch_id: i,\n    autorisation: aut?.decision ?? 'aucune',\n    resultat: res ? 'termine' : (inc.length ? 'incident' : 'non_realise'),\n    erreur_cible_mm: num(res?.erreur_cible_mm),\n    erreur_passage_mm: num(res?.erreur_passage_mm),\n    duree_s: num(res?.duree_s),\n    ouverture_avant_mm: num(res?.ouverture_avant_mm),\n    ouverture_apres_mm: num(reo?.ouverture_apres_mm),\n    incidents: inc.map(x => x.type).join(', ')\n  });\n}\n\nconst rejets = {};\nincs.filter(x => !isTraitement(x)).forEach(x => { rejets[x.type] = (rejets[x.type] || 0) + 1; });\nconst termines = points.filter(p => p.resultat === 'termine').length;\nconst critique = incs.some(x => x.gravite === 'critique' && !isTraitement(x));\nconst medCible = med(points.map(p => p.erreur_cible_mm));\nconst medPassage = med(points.map(p => p.erreur_passage_mm));\n\nreturn {\n  run_id,\n  indicateurs: {\n    points_total: NB_POINTS,\n    points_termines: termines,\n    sequence_complete: termines === NB_POINTS && !critique,\n    incident_critique: critique,\n    rejets_par_type: rejets,\n    erreur_mediane_cible_mm: medCible,\n    erreur_mediane_passage_mm: medPassage,\n    conforme_cible: medCible !== null && medCible <= SEUIL_MM,\n    conforme_passage: medPassage !== null && medPassage <= SEUIL_MM,\n    seuil_mm: SEUIL_MM\n  },\n  points\n};"
        }
      },
      {
        "id": "4078b6cd-af86-4a69-a5b8-57c476a7cb91",
        "label": "Rédiger bilan ",
        "kind": "function",
        "description": "Executes custom JavaScript code on the input data.",
        "x": 672.5,
        "y": 666.0,
        "parameters": {
          "code": "const d = (input && (input.data ?? input.body ?? input)) ?? {};\nconst ind = d.indicateurs, pts = d.points;\nconst f = (v) => v === null || v === undefined ? 'n/d' : v;\n\nlet synthese = `Essai ${d.run_id} : ${ind.points_termines} point(s) terminé(s) sur ${ind.points_total}. `;\nsynthese += ind.sequence_complete ? 'Séquence complète sans incident critique. ' : 'Séquence non complète ou avec incident critique. ';\nsynthese += `Erreur médiane des cibles : ${f(ind.erreur_mediane_cible_mm)} mm ; des passages : ${f(ind.erreur_mediane_passage_mm)} mm (seuil ${ind.seuil_mm} mm). `;\nconst types = Object.keys(ind.rejets_par_type);\nsynthese += types.length ? 'Incidents : ' + types.map(t => `${t} (${ind.rejets_par_type[t]})`).join(', ') + '. ' : 'Aucun incident enregistré. ';\nsynthese += 'L\\'ouverture avant/après est un indicateur géométrique de la simulation, sans valeur clinique.';\n\nconst detail = pts.map(p => `Point ${p.stitch_id} : accord ${p.autorisation}, ${p.resultat}, ouverture ${f(p.ouverture_avant_mm)} -> ${f(p.ouverture_apres_mm)} mm` + (p.incidents ? `, incident(s) : ${p.incidents}` : '')).join(' | ');\n\nreturn {\n  report_id: `${d.run_id}-bilan-${Date.now()}`,\n  run_id: String(d.run_id ?? ''),\n  indicateurs_json: JSON.stringify({ indicateurs: ind, points: pts }),\n  synthese: synthese + ' ' + detail,\n  horodatage: new Date().toISOString()\n};"
        }
      },
      {
        "id": "412e7b52-e099-4e41-ae20-dcc8702f4022",
        "label": "Enregistrer bilan",
        "kind": "action-node",
        "description": "Create, read, update, delete and list Airtable records",
        "x": 847.5,
        "y": 660.0,
        "parameters": {
          "operation": "Append data to table",
          "apiKey": "*** (Token Airtable configuré)",
          "baseId": "appgJ0a8Ry22fWdhA",
          "tableName": "reports",
          "recordData": [
            {
              "fieldName": "report_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Rédiger bilan ",
                "outputId": "success",
                "path": "report_id"
              }
            },
            {
              "fieldName": "run_id",
              "fieldValue": {
                "$expr": "output",
                "node": "Rédiger bilan ",
                "outputId": "success",
                "path": "run_id"
              }
            },
            {
              "fieldName": "indicateurs_json",
              "fieldValue": {
                "$expr": "output",
                "node": "Rédiger bilan ",
                "outputId": "success",
                "path": "indicateurs_json"
              }
            },
            {
              "fieldName": "synthese",
              "fieldValue": {
                "$expr": "output",
                "node": "Rédiger bilan ",
                "outputId": "success",
                "path": "synthese"
              }
            },
            {
              "fieldName": "horodatage",
              "fieldValue": {
                "$expr": "output",
                "node": "Rédiger bilan ",
                "outputId": "success",
                "path": "horodatage"
              }
            }
          ]
        }
      }
    ],
    "connections": [
      {
        "id": "xy-edge__96e0abaa-6f4a-4aec-9afd-08a49274b9a4success-eaf98ab0-e9c2-4a88-a039-e84824f730b9input",
        "source": "96e0abaa-6f4a-4aec-9afd-08a49274b9a4",
        "target": "eaf98ab0-e9c2-4a88-a039-e84824f730b9",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__eaf98ab0-e9c2-4a88-a039-e84824f730b9success-a0ca6a96-690d-44fc-a724-669a694fbfe5input",
        "source": "eaf98ab0-e9c2-4a88-a039-e84824f730b9",
        "target": "a0ca6a96-690d-44fc-a724-669a694fbfe5",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__a0ca6a96-690d-44fc-a724-669a694fbfe5true-5d44a375-9b72-4cd2-aa1c-0c488b03b662input",
        "source": "a0ca6a96-690d-44fc-a724-669a694fbfe5",
        "target": "5d44a375-9b72-4cd2-aa1c-0c488b03b662",
        "sourceHandle": "true"
      },
      {
        "id": "xy-edge__5d44a375-9b72-4cd2-aa1c-0c488b03b662success-28bba95a-2736-4b34-b29b-d0aaab10624binput",
        "source": "5d44a375-9b72-4cd2-aa1c-0c488b03b662",
        "target": "28bba95a-2736-4b34-b29b-d0aaab10624b",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__a0ca6a96-690d-44fc-a724-669a694fbfe5false-0667c020-eb54-4d8e-9b12-3af111bcc6f8input",
        "source": "a0ca6a96-690d-44fc-a724-669a694fbfe5",
        "target": "0667c020-eb54-4d8e-9b12-3af111bcc6f8",
        "sourceHandle": "false"
      },
      {
        "id": "xy-edge__28bba95a-2736-4b34-b29b-d0aaab10624bsuccess-0a5c0dd0-8589-4ee4-91c4-d7c00833639einput",
        "source": "28bba95a-2736-4b34-b29b-d0aaab10624b",
        "target": "0a5c0dd0-8589-4ee4-91c4-d7c00833639e",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__0667c020-eb54-4d8e-9b12-3af111bcc6f8success-0a5c0dd0-8589-4ee4-91c4-d7c00833639einput",
        "source": "0667c020-eb54-4d8e-9b12-3af111bcc6f8",
        "target": "0a5c0dd0-8589-4ee4-91c4-d7c00833639e",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__0a5c0dd0-8589-4ee4-91c4-d7c00833639esuccess-bd5b3db1-460c-430e-af2a-a9f032de41c1input",
        "source": "0a5c0dd0-8589-4ee4-91c4-d7c00833639e",
        "target": "bd5b3db1-460c-430e-af2a-a9f032de41c1",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__af9a56a4-6d45-4cad-9407-e0e8f6d7e1dcsuccess-562ce14b-882f-4302-a312-d338d000e82binput",
        "source": "af9a56a4-6d45-4cad-9407-e0e8f6d7e1dc",
        "target": "562ce14b-882f-4302-a312-d338d000e82b",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__562ce14b-882f-4302-a312-d338d000e82bsuccess-efadb155-6e11-483a-bb72-c57ef3902bbainput",
        "source": "562ce14b-882f-4302-a312-d338d000e82b",
        "target": "efadb155-6e11-483a-bb72-c57ef3902bba",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__efadb155-6e11-483a-bb72-c57ef3902bbasuccess-4078b6cd-af86-4a69-a5b8-57c476a7cb91input",
        "source": "efadb155-6e11-483a-bb72-c57ef3902bba",
        "target": "4078b6cd-af86-4a69-a5b8-57c476a7cb91",
        "sourceHandle": "success"
      },
      {
        "id": "xy-edge__4078b6cd-af86-4a69-a5b8-57c476a7cb91success-412e7b52-e099-4e41-ae20-dcc8702f4022input",
        "source": "4078b6cd-af86-4a69-a5b8-57c476a7cb91",
        "target": "412e7b52-e099-4e41-ae20-dcc8702f4022",
        "sourceHandle": "success"
      }
    ]
  }
};
