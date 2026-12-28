# iOS Shortcut: "Resumir audio"

Share a WhatsApp voice note from the iPhone share sheet and get its summary on screen.
Action names are given as `English (Spanish iOS)`.

## Build the shortcut

1. Open **Shortcuts (Atajos)** → **+** → name it `Resumir audio`.
2. Open the shortcut details (ⓘ / settings icon):
   - Enable **Show in Share Sheet (Mostrar en la hoja para compartir)**.
   - Share Sheet types: keep only **Files (Archivos)** and **Media (Contenido multimedia)**.
   - Check that the shortcut now starts with the block
     **Receive Files and Media from Share Sheet (Recibir Archivos y Contenido multimedia de Hoja para compartir)**.
     Without it, the shortcut never appears in the share sheet.
3. Add **Get Contents of URL (Obtener contenido de URL)**:
   - URL: `https://resumenes-whatsapp.onrender.com/summarize`
   - Expand the options (▸):
     - Method (Método): `POST`
     - Headers (Encabezados) → Add new header: key `Authorization`, value `Bearer <API_TOKEN>`
     - Request Body (Cuerpo de la solicitud): `Form (Formulario)` → Add new field → type **File (Archivo)**,
       key `audio`, value: the magic variable **Shortcut Input (Entrada del atajo)**.
4. Add **Get Dictionary Value (Obtener valor del diccionario)**:
   - Get **Value (Valor)** for key `summary` in **Contents of URL (Contenido de la URL)**.
5. Add **Show Result (Mostrar resultado)** with **Dictionary Value (Valor del diccionario)**.

Optional: add **Copy to Clipboard (Copiar al portapapeles)** after step 4 to paste the summary elsewhere.

## Use it from WhatsApp

1. Long-press the voice note → **Forward (Reenviar)**. This alone only lists WhatsApp chats.
2. With the note selected, tap the **share** icon (square with an up arrow, bottom right; not the curved
   forward arrow). The iOS share sheet opens.
3. Scroll down the actions list to **Resumir audio**. If it is missing, tap **Edit Actions… (Editar acciones…)**
   and enable it.
4. The first run asks for permission to contact `resumenes-whatsapp.onrender.com` → **Allow (Permitir)**.

## Troubleshooting

| What you see | Cause | Fix |
| --- | --- | --- |
| Empty result or `Unauthorized` | Wrong header | Value must be `Bearer ` + token (one space), key exactly `Authorization`. |
| `Missing "audio" file field` | Body field key or type | Field key `audio`, type **File**, value **Shortcut Input**. |
| `Unsupported audio format` | Not an audio file shared | Share the voice note itself, not the chat. |
| Long wait, then timeout | Render free plan cold start (~50 s) | Run it again, or set up the keep-alive ping (see README "Cold starts"). |

To debug, temporarily replace step 5 with **Show Result** on **Contents of URL** to see the full JSON response.

## Security

The token is stored inside the shortcut. Do not share the shortcut (iCloud link) with anyone: it would give them your token.
If it leaks, generate a new `API_TOKEN`, update it in Render (Environment) and in the shortcut header.
