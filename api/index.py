from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload
import io
import os
import re
import urllib.request
import json
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from pydantic import BaseModel
from typing import Optional

class BookingNotification(BaseModel):
    customer_name: str
    phone_number: str
    location_data: str
    checkup_date: str
    time_slot: str

class PartnerNotification(BaseModel):
    partner_name: str
    phone_number: str

app = FastAPI()

# The public folder ID provided
FOLDER_ID = '1rtAgG3tsUk8KdiIzDSE2hZSCBrqOM_-4'
# API Key should be set in Vercel Environment Variables
API_KEY = os.environ.get("GOOGLE_API_KEY")

@app.get("/api/check-pdf")
def check_pdf(serialNumber: str):
    if not API_KEY:
        raise HTTPException(status_code=500, detail="Server misconfiguration: API Key missing")

    try:
        service = build('drive', 'v3', developerKey=API_KEY)
        
        # We use 'contains' to ensure we match even if named 'SERIAL.pdf' or 'Report_SERIAL.pdf'
        # but also filter by application/pdf MIME type
        query = f"'{FOLDER_ID}' in parents and name contains '{serialNumber}' and mimeType = 'application/pdf' and trashed = false"
        
        results = service.files().list(
            q=query, 
            pageSize=1, 
            fields="files(id, name, webViewLink)"
        ).execute()
        
        files = results.get('files', [])

        if files:
            return {"exists": True, "webViewLink": files[0]['webViewLink'], "name": files[0]['name']}
        
        return {"exists": False}

    except Exception as e:
        print(f"Error checking PDF in Drive: {str(e)}")
        return {"exists": False, "error": str(e)}

@app.get("/api/fetch-report")
def fetch_report(productId: str):
    if not API_KEY:
        # Fallback for demo purposes if no key is present, though this won't work for real Drive calls
        print("Warning: GOOGLE_API_KEY is not set.")
        raise HTTPException(status_code=500, detail="Server misconfiguration: API Key missing")

    try:
        # 1. Setup Drive Service
        service = build('drive', 'v3', developerKey=API_KEY)

        # 2. Search for the file (exclude PDFs and folders so we pick the Excel/Sheet file)
        safe_id = productId.replace("'", "\\'")
        query = (
            f"'{FOLDER_ID}' in parents and name contains '{safe_id}' "
            "and mimeType != 'application/pdf' "
            "and mimeType != 'application/vnd.google-apps.folder' "
            "and trashed = false"
        )
        results = service.files().list(
            q=query,
            pageSize=20,
            fields="files(id, name, mimeType)"
        ).execute()

        files = results.get('files', [])

        if not files:
            raise HTTPException(status_code=404, detail="Product ID not found in database")

        # Prefer .xlsx / .xls / Google Sheets / .csv
        def _file_priority(f):
            name_l = (f.get('name') or '').lower()
            mt = f.get('mimeType') or ''
            if name_l.endswith('.xlsx'):
                return 0
            if name_l.endswith('.xls'):
                return 1
            if mt == 'application/vnd.google-apps.spreadsheet':
                return 2
            if name_l.endswith('.csv'):
                return 3
            return 4

        files.sort(key=_file_priority)
        chosen = files[0]
        file_id = chosen['id']
        file_name = chosen['name']
        mime_type = chosen.get('mimeType') or ''

        # 3. Download (or export if Google Sheet)
        if mime_type == 'application/vnd.google-apps.spreadsheet':
            request = service.files().export_media(
                fileId=file_id,
                mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            )
            if not file_name.lower().endswith('.xlsx'):
                file_name = f"{file_name}.xlsx"
        else:
            request = service.files().get_media(fileId=file_id)

        file_stream = io.BytesIO()
        downloader = MediaIoBaseDownload(file_stream, request)

        done = False
        while done is False:
            status, done = downloader.next_chunk()

        # 4. Return file content
        file_stream.seek(0)
        return Response(
            content=file_stream.read(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={file_name}"}
        )

    except Exception as e:
        print(f"Error fetching from Drive: {str(e)}")
        # If it's our own 404, re-raise it
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=f"Failed to retrieve report: {str(e)}")

@app.post("/api/notify-slack")
def notify_slack(booking: BookingNotification):
    webhook_url = os.environ.get("SLACK_WEBHOOK_URL")
    
    if not webhook_url:
        print("Warning: SLACK_WEBHOOK_URL is not set.")
        raise HTTPException(status_code=500, detail="Slack webhook disabled")
    
    message = {
        "text": f"🟢 *New Free Checkup Booking!*\n*Name:* {booking.customer_name}\n*Phone:* {booking.phone_number}\n*Date:* {booking.checkup_date}\n*Time Slot:* {booking.time_slot}\n*Location:* {booking.location_data}"
    }
    
    req = urllib.request.Request(webhook_url, data=json.dumps(message).encode('utf-8'), headers={'Content-Type': 'application/json'})
    
    try:
        with urllib.request.urlopen(req) as response:
            if response.getcode() == 200:
                return {"status": "success"}
            else:
                raise HTTPException(status_code=500, detail="Failed to send Slack notification")
    except Exception as e:
        print(f"Slack webhook error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to notify Slack: {str(e)}")

@app.post("/api/notify-partner-slack")
def notify_partner_slack(partner: PartnerNotification):
    webhook_url = os.environ.get("SLACK_PARTNERS_WEBHOOK_URL")
    
    if not webhook_url:
        print("Warning: SLACK_PARTNERS_WEBHOOK_URL is not set.")
        raise HTTPException(status_code=500, detail="Slack partners webhook disabled")
    
    message = {
        "text": f"🤝 *New Partner Registration!*\n*Business Details:* {partner.partner_name}\n*Phone Contact:* {partner.phone_number}\n_Please review the admin dashboard for partner verification._"
    }
    
    req = urllib.request.Request(webhook_url, data=json.dumps(message).encode('utf-8'), headers={'Content-Type': 'application/json'})
    
    try:
        with urllib.request.urlopen(req) as response:
            if response.getcode() == 200:
                return {"status": "success"}
            else:
                raise HTTPException(status_code=500, detail="Failed to send Slack notification")
    except Exception as e:
        print(f"Slack webhook error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to notify Slack: {str(e)}")

class WarrantyEmail(BaseModel):
    customer_name: str
    customer_email: str

@app.post("/api/send-warranty-email")
def send_warranty_email(data: WarrantyEmail):
    gmail_user = "datlioncnergy@gmail.com"
    gmail_password = os.environ.get("GMAIL_APP_PASSWORD")

    if not gmail_password:
        print("Warning: GMAIL_APP_PASSWORD is not set.")
        raise HTTPException(status_code=500, detail="Email service not configured")

    html_body = f"""
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff;">
      <div style="background: #1A1C19; padding: 32px 24px; text-align: center;">
        <h1 style="color: #78AD3E; margin: 0; font-size: 28px; letter-spacing: 2px;">DC ENERGY</h1>
        <p style="color: #ffffff; margin: 8px 0 0; font-size: 12px; letter-spacing: 4px; text-transform: uppercase;">Warranty Confirmation</p>
      </div>
      <div style="padding: 32px 24px;">
        <p style="color: #1A1C19; font-size: 16px; margin: 0 0 16px;">Dear <strong>{data.customer_name}</strong>,</p>
        <p style="color: #555; font-size: 15px; line-height: 1.6; margin: 0 0 24px;">
          Thank you for registering your DC Energy product! Your warranty has been successfully recorded in our system.
        </p>
        <div style="background: #f0fbe4; border: 2px solid #78AD3E; border-radius: 16px; padding: 20px; margin: 0 0 24px;">
          <p style="color: #1A1C19; font-weight: bold; margin: 0 0 8px; font-size: 14px;">📄 IMPORTANT</p>
          <p style="color: #555; font-size: 14px; line-height: 1.5; margin: 0;">
            Please keep your <strong>purchase invoice</strong> safe. It serves as your official proof of warranty for any future service or claim.
          </p>
        </div>
        <p style="color: #555; font-size: 14px; line-height: 1.6; margin: 0 0 24px;">
          If you have any questions or need support, feel free to reach out to us at <a href="mailto:datlioncnergy@gmail.com" style="color: #78AD3E; font-weight: bold;">datlioncnergy@gmail.com</a>.
        </p>
        <p style="color: #1A1C19; font-size: 14px; margin: 0;">
          Warm regards,<br/><strong>DC Energy Team</strong>
        </p>
      </div>
      <div style="background: #f5f5f5; padding: 16px 24px; text-align: center; border-top: 1px solid #e0e0e0;">
        <p style="color: #999; font-size: 11px; margin: 0;">© 2025 DC Energy. All rights reserved.</p>
      </div>
    </div>
    """

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "DC Energy — Warranty Registration Confirmed ✅"
    msg["From"] = gmail_user
    msg["To"] = data.customer_email
    msg.attach(MIMEText(html_body, "html"))

    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
            server.login(gmail_user, gmail_password)
            server.sendmail(gmail_user, data.customer_email, msg.as_string())
        return {"status": "success"}
    except Exception as e:
        print(f"Email send error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to send confirmation email: {str(e)}")


class BookingEmail(BaseModel):
    customer_name: str
    customer_email: str
    checkup_date: str
    time_slot: str

@app.post("/api/send-booking-email")
def send_booking_email(data: BookingEmail):
    gmail_user = "datlioncnergy@gmail.com"
    gmail_password = os.environ.get("GMAIL_APP_PASSWORD")

    if not gmail_password:
        print("Warning: GMAIL_APP_PASSWORD is not set.")
        raise HTTPException(status_code=500, detail="Email service not configured")

    html_body = f"""
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff;">
      <div style="background: #1A1C19; padding: 32px 24px; text-align: center;">
        <h1 style="color: #78AD3E; margin: 0; font-size: 28px; letter-spacing: 2px;">DC ENERGY</h1>
        <p style="color: #ffffff; margin: 8px 0 0; font-size: 12px; letter-spacing: 4px; text-transform: uppercase;">Checkup Booking Confirmed</p>
      </div>
      <div style="padding: 32px 24px;">
        <p style="color: #1A1C19; font-size: 16px; margin: 0 0 16px;">Dear <strong>{data.customer_name}</strong>,</p>
        <p style="color: #555; font-size: 15px; line-height: 1.6; margin: 0 0 24px;">
          Your request for a free technical checkup has been successfully added to our service queue. 
        </p>
        <div style="background: #f0fbe4; border: 2px solid #78AD3E; border-radius: 16px; padding: 20px; margin: 0 0 24px;">
          <p style="color: #1A1C19; font-weight: bold; margin: 0 0 8px; font-size: 14px;">📅 BOOKING DETAILS</p>
          <p style="color: #555; font-size: 14px; line-height: 1.5; margin: 0;">
            <strong>Date:</strong> {data.checkup_date}<br/>
            <strong>Time Slot:</strong> {data.time_slot}
          </p>
        </div>
        <p style="color: #555; font-size: 14px; line-height: 1.6; margin: 0 0 24px;">
          Our technician will contact you shortly before arrival. If you need to reschedule, please reply to this email or reach out to us at <a href="mailto:datlioncnergy@gmail.com" style="color: #78AD3E; font-weight: bold;">datlioncnergy@gmail.com</a>.
        </p>
        <p style="color: #1A1C19; font-size: 14px; margin: 0;">
          Warm regards,<br/><strong>DC Energy Team</strong>
        </p>
      </div>
      <div style="background: #f5f5f5; padding: 16px 24px; text-align: center; border-top: 1px solid #e0e0e0;">
        <p style="color: #999; font-size: 11px; margin: 0;">© 2025 DC Energy. All rights reserved.</p>
      </div>
    </div>
    """

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "DC Energy — Checkup Booking Confirmed ✅"
    msg["From"] = gmail_user
    msg["To"] = data.customer_email
    msg.attach(MIMEText(html_body, "html"))

    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
            server.login(gmail_user, gmail_password)
            server.sendmail(gmail_user, data.customer_email, msg.as_string())
        return {"status": "success"}
    except Exception as e:
        print(f"Email send error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to send booking confirmation email: {str(e)}")


# ================= PLANT INVENTORY TRACEABILITY (BMS + CELL DATA) =================
PLANT_SUPABASE_URL = os.environ.get("PLANT_SUPABASE_URL", "https://supabase.cnergy.co.in")
PLANT_SUPABASE_KEY = os.environ.get(
    "PLANT_SUPABASE_KEY",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJhbm9uIiwKICAgICJpc3MiOiAic3VwYWJhc2UtZGVtbyIsCiAgICAiaWF0IjogMTY0MTc2OTIwMCwKICAgICJleHAiOiAxNzk5NTM1NjAwCn0.dc_X5iR_VP_qT0zsiyj_I_OZ2T9FtRU2BBNWN8Bu4GE",
)


def _supabase_get(path_and_query: str):
    url = f"{PLANT_SUPABASE_URL.rstrip('/')}/rest/v1/{path_and_query}"
    req = urllib.request.Request(
        url,
        headers={
            "apikey": PLANT_SUPABASE_KEY,
            "Authorization": f"Bearer {PLANT_SUPABASE_KEY}",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _to_base36(num: int) -> str:
    chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    if num <= 0:
        return "0"
    out = []
    while num > 0:
        num, rem = divmod(num, 36)
        out.append(chars[rem])
    return "".join(reversed(out))


def _generate_unit_ids(fg: dict, all_fgs: list, recipe_map: dict) -> list:
    import datetime

    qty = int(fg.get("quantity") or 0)
    if qty <= 0:
        return []
    recipe_id = fg.get("recipeId") or ""
    recipe_name = (recipe_map.get(recipe_id, {}) or {}).get("name") or "Unknown"
    import re

    clean_name = re.sub(r"[^a-zA-Z0-9]", "", recipe_name).upper()
    name_part = clean_name[:4]
    ts = int(fg.get("timestamp") or 0)
    legacy_cutoff = 1739000000000

    if ts < legacy_cutoff:
        dt = datetime.datetime.fromtimestamp(ts / 1000.0)
        date_part = dt.strftime("%d%m%y")
        time_part = dt.strftime("%H%M")
        base_id = f"{name_part}-{date_part}-{time_part}"
        same_min = [
            g for g in all_fgs
            if g.get("id") == fg.get("id")
            or (g.get("recipeId") == recipe_id and int((g.get("timestamp") or 0) // 60000) == int(ts // 60000))
        ]
        if len(same_min) > 1:
            same_min.sort(key=lambda g: str(g.get("id") or ""))
            idx = next((i for i, g in enumerate(same_min) if g.get("id") == fg.get("id")), 0)
            if idx > 0:
                base_id = f"{base_id}-{idx + 1}"
    else:
        rev_str = str(ts)[::-1]
        time_part = _to_base36(int(rev_str))
        base_id = f"{name_part}-{time_part}"
        same_ts = [
            g for g in all_fgs
            if g.get("id") == fg.get("id")
            or (g.get("recipeId") == recipe_id and int(g.get("timestamp") or 0) == ts)
        ]
        if len(same_ts) > 1:
            same_ts.sort(key=lambda g: str(g.get("id") or ""))
            idx = next((i for i, g in enumerate(same_ts) if g.get("id") == fg.get("id")), 0)
            if idx > 0:
                base_id = f"{base_id}{chr(65 + (idx - 1))}"

    padding = len(str(qty))
    return [f"{base_id}-{str(i).zfill(padding)}" for i in range(1, qty + 1)]


def _is_bms_good(rg: dict) -> bool:
    cat = (rg.get("category") or "").strip().lower()
    name = (rg.get("name") or "").strip().lower()
    return any(k in cat or k in name for k in ("bms", "pcm", "pcb"))


def _is_cell_good(rg: dict) -> bool:
    cat = (rg.get("category") or "").strip().lower()
    name = (rg.get("name") or "").strip().lower()
    if _is_bms_good(rg):
        return False
    if any(k in name for k in ("holder", "spacer", "strip", "tape", "bracket", "screw", "wire", "connector", "cabinet", "sleeve", "epoxy", "busbar")):
        return False
    return "cell" in cat or "cell" in name


def _format_capacity_fields(val):
    if val is None:
        return None, None, None
    try:
        num = float(val)
    except (TypeError, ValueError):
        return None, None, None
    if num <= 0:
        return None, None, None
    if num < 500:
        ah = round(num, 3)
        mah = int(round(num * 1000))
        return ah, mah, f"{num:.2f} Ah ({mah:,} mAh)"
    ah = round(num / 1000.0, 3)
    mah = int(round(num))
    return ah, mah, f"{(num / 1000.0):.2f} Ah ({mah:,} mAh)"


@app.get("/api/unit-traceability")
def get_unit_traceability(productId: str):
    import re
    import urllib.parse

    clean_query = re.sub(r"\.(xlsx|xls|csv)$", "", (productId or "").strip(), flags=re.I).strip()
    if not clean_query:
        return {"found": False, "error": "productId is required"}

    try:
        finished_goods = _supabase_get("finished_goods?select=*&order=timestamp.desc")
        recipes = _supabase_get("recipes?select=id,name,components")
        received_goods = _supabase_get("received_goods?select=id,name,category,makeModel,supplier,invoiceNumber,invoiceNo,uom")

        recipe_map = {r["id"]: r for r in recipes if r.get("id")}
        rg_map = {g["id"]: g for g in received_goods if g.get("id")}

        matched_fg = None
        matched_unit_id = None
        matched_unit_index = 0
        query_lower = clean_query.lower()

        # Pass 1: exact match in unitComponentMap keys or deterministic generated unit IDs
        for fg in finished_goods:
            ucm = fg.get("unitComponentMap") or fg.get("unit_component_map") or {}
            gen_ids = _generate_unit_ids(fg, finished_goods, recipe_map)
            for idx, uid in enumerate(gen_ids):
                if uid.lower() == query_lower:
                    matched_fg = fg
                    matched_unit_id = uid
                    matched_unit_index = idx
                    break
            if matched_fg:
                break
            for uid in ucm.keys():
                if uid.lower() == query_lower:
                    matched_fg = fg
                    matched_unit_id = uid
                    matched_unit_index = gen_ids.index(uid) if uid in gen_ids else 0
                    break
            if matched_fg:
                break

        # Pass 2: prefix/contains match (e.g. Drive filename like "128V-XLL5UDYJ-1 lethionbms") or jobRef
        if not matched_fg:
            for fg in finished_goods:
                ucm = fg.get("unitComponentMap") or fg.get("unit_component_map") or {}
                gen_ids = _generate_unit_ids(fg, finished_goods, recipe_map)
                all_uids = list(dict.fromkeys([*ucm.keys(), *gen_ids]))
                for idx, uid in enumerate(all_uids):
                    if uid and (uid.lower() in query_lower or query_lower in uid.lower()):
                        matched_fg = fg
                        matched_unit_id = uid
                        matched_unit_index = idx if idx < len(gen_ids) else 0
                        break
                if matched_fg:
                    break
                job_ref = str(fg.get("jobRef") or "").strip()
                if job_ref and job_ref.lower() == query_lower:
                    matched_fg = fg
                    matched_unit_id = (all_uids[0] if all_uids else clean_query)
                    matched_unit_index = 0
                    break

        if not matched_fg:
            return {"found": False, "productId": clean_query}

        recipe = recipe_map.get(matched_fg.get("recipeId") or "", {}) or {}
        ucm = matched_fg.get("unitComponentMap") or matched_fg.get("unit_component_map") or {}
        unit_comp_map = ucm.get(matched_unit_id) or {}
        consumed_serials_map = matched_fg.get("consumedSerials") or matched_fg.get("consumed_serials") or {}
        unit_meta = (matched_fg.get("unitMetadata") or matched_fg.get("unit_metadata") or {}).get(matched_unit_id) or {}

        bms_list = []
        cell_batches = {}  # rg_id -> [serials]

        # 1. Extract from unitComponentMap first
        for rg_id, sns in unit_comp_map.items():
            rg = rg_map.get(rg_id, {"id": rg_id, "name": rg_id})
            clean_sns = [str(s).strip() for s in (sns or []) if str(s).strip()]
            if _is_bms_good(rg):
                bms_list.append({
                    "receivedGoodId": rg_id,
                    "name": rg.get("name") or "BMS",
                    "makeModel": rg.get("makeModel") or "",
                    "serials": [s for s in clean_sns if not s.startswith("BULK-")],
                    "rawTokens": clean_sns,
                    "supplier": rg.get("supplier") or "",
                    "invoiceNumber": rg.get("invoiceNumber") or rg.get("invoiceNo") or "",
                })
            elif _is_cell_good(rg):
                cell_batches[rg_id] = clean_sns

        # 2. Fallback / Supplement BMS from fg.consumedSerials if not present in unitComponentMap
        if not bms_list and consumed_serials_map:
            bms_pool = []
            for rg_id, sns in consumed_serials_map.items():
                rg = rg_map.get(rg_id, {})
                if _is_bms_good(rg):
                    for s in (sns or []):
                        bms_pool.append((rg_id, rg, str(s).strip()))
            if bms_pool:
                target_entry = bms_pool[matched_unit_index] if matched_unit_index < len(bms_pool) else bms_pool[0]
                rg_id, rg, token = target_entry
                bms_list.append({
                    "receivedGoodId": rg_id,
                    "name": rg.get("name") or "BMS",
                    "makeModel": rg.get("makeModel") or "",
                    "serials": [] if token.startswith("BULK-") else [token],
                    "rawTokens": [token],
                    "supplier": rg.get("supplier") or "",
                    "invoiceNumber": rg.get("invoiceNumber") or rg.get("invoiceNo") or "",
                })

        # 3. Fallback Cells from fg.consumedSerials if not present in unitComponentMap
        if not cell_batches and consumed_serials_map:
            cell_per_unit = 0
            for comp in (recipe.get("components") or []):
                cid = comp.get("receivedGoodId")
                cname = (comp.get("masterItemName") or "").lower()
                crg = rg_map.get(cid, {}) if cid else {}
                if (cid and _is_cell_good(crg)) or ("cell" in cname and "holder" not in cname):
                    cell_per_unit += int(comp.get("quantityPerUnit") or 0)
            cell_pool = []
            for rg_id, sns in consumed_serials_map.items():
                rg = rg_map.get(rg_id, {})
                if _is_cell_good(rg):
                    for s in (sns or []):
                        cell_pool.append((rg_id, str(s).strip()))
            if cell_per_unit <= 0 and int(matched_fg.get("quantity") or 0) > 0:
                cell_per_unit = len(cell_pool) // int(matched_fg.get("quantity") or 1)
            if cell_per_unit > 0 and cell_pool:
                start = matched_unit_index * cell_per_unit
                sliced = cell_pool[start : start + cell_per_unit]
                for rg_id, sn in sliced:
                    cell_batches.setdefault(rg_id, []).append(sn)

        # 4. Fetch test_results for all matched cell batches
        tr_by_batch_and_sn = {}
        tr_by_sn = {}
        if cell_batches:
            batch_ids_param = ",".join(urllib.parse.quote(bid, safe="") for bid in cell_batches.keys())
            trs = _supabase_get(
                f"test_results?receivedGoodId=in.({batch_ids_param})&select=receivedGoodId,serialNumber,voltage,resistance,capacity,grade,location,timestamp"
            )
            for tr in trs:
                bid = str(tr.get("receivedGoodId") or "")
                sn = str(tr.get("serialNumber") or "").strip()
                if sn:
                    tr_by_batch_and_sn[(bid, sn.lower())] = tr
                    if sn.lower() not in tr_by_sn:
                        tr_by_sn[sn.lower()] = tr

        cells_out = []
        cap_ahs = []
        irs = []
        volts = []
        for rg_id, sns in cell_batches.items():
            rg = rg_map.get(rg_id, {})
            batch_name = rg.get("name") or "Cell Batch"
            make_model = rg.get("makeModel") or ""
            for sn in sns:
                tr = tr_by_batch_and_sn.get((rg_id, sn.lower())) or tr_by_sn.get(sn.lower()) or {}
                raw_cap = tr.get("capacity")
                raw_ir = tr.get("resistance")
                raw_v = tr.get("voltage")
                ah, mah, cap_fmt = _format_capacity_fields(raw_cap)
                if ah is not None:
                    cap_ahs.append(ah)
                if raw_ir is not None:
                    try:
                        irs.append(float(raw_ir))
                    except (TypeError, ValueError):
                        pass
                if raw_v is not None:
                    try:
                        volts.append(float(raw_v))
                    except (TypeError, ValueError):
                        pass
                cells_out.append({
                    "serialNumber": sn,
                    "batchId": rg_id,
                    "batchName": batch_name,
                    "makeModel": make_model,
                    "voltage": round(float(raw_v), 4) if raw_v is not None else None,
                    "resistance": round(float(raw_ir), 3) if raw_ir is not None else None,
                    "capacity": raw_cap,
                    "capacityAh": ah,
                    "capacityMah": mah,
                    "capacityFormatted": cap_fmt or "-",
                    "grade": tr.get("grade") or "",
                    "location": tr.get("location") or "",
                })

        summary = {
            "totalCells": len(cells_out),
            "testedCells": sum(1 for c in cells_out if c["voltage"] is not None or c["resistance"] is not None or c["capacity"] is not None),
            "minCapacityAh": round(min(cap_ahs), 3) if cap_ahs else None,
            "maxCapacityAh": round(max(cap_ahs), 3) if cap_ahs else None,
            "avgCapacityAh": round(sum(cap_ahs) / len(cap_ahs), 3) if cap_ahs else None,
            "avgResistance": round(sum(irs) / len(irs), 3) if irs else None,
            "minResistance": round(min(irs), 3) if irs else None,
            "maxResistance": round(max(irs), 3) if irs else None,
            "avgVoltage": round(sum(volts) / len(volts), 4) if volts else None,
            "minVoltage": round(min(volts), 4) if volts else None,
            "maxVoltage": round(max(volts), 4) if volts else None,
        }

        return {
            "found": True,
            "unitId": matched_unit_id,
            "finishedGoodId": matched_fg.get("id"),
            "jobRef": matched_fg.get("jobRef") or "",
            "recipeName": recipe.get("name") or "",
            "mfgTimestamp": matched_fg.get("timestamp"),
            "unitMetadata": unit_meta,
            "bms": bms_list,
            "cells": cells_out,
            "summary": summary,
        }
    except Exception as e:
        print(f"Error fetching unit traceability: {str(e)}")
        return {"found": False, "error": str(e)}


PLANT_SUPABASE_SERVICE_KEY = os.environ.get(
    "PLANT_SUPABASE_SERVICE_KEY",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyAgCiAgICAicm9sZSI6ICJzZXJ2aWNlX3JvbGUiLAogICAgImlzcyI6ICJzdXBhYmFzZS1kZW1vIiwKICAgICJpYXQiOiAxNjQxNzY5MjAwLAogICAgImV4cCI6IDE3OTk1MzU2MDAKfQ.DaYlNEoUrrEn2Ig7tqibS-PHK5vgusbcbo7X36XVt4Q",
)


def _supabase_storage_upload(bucket: str, object_path: str, data: bytes, content_type: str = "application/pdf"):
    import urllib.error
    base = PLANT_SUPABASE_URL.rstrip("/")
    # Ensure bucket exists (idempotent)
    bucket_req = urllib.request.Request(
        f"{base}/storage/v1/bucket",
        data=json.dumps({"id": bucket, "name": bucket, "public": True}).encode("utf-8"),
        headers={
            "apikey": PLANT_SUPABASE_SERVICE_KEY,
            "Authorization": f"Bearer {PLANT_SUPABASE_SERVICE_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(bucket_req, timeout=10):
            pass
    except urllib.error.HTTPError:
        pass

    upload_req = urllib.request.Request(
        f"{base}/storage/v1/object/{bucket}/{object_path}",
        data=data,
        headers={
            "apikey": PLANT_SUPABASE_SERVICE_KEY,
            "Authorization": f"Bearer {PLANT_SUPABASE_SERVICE_KEY}",
            "Content-Type": content_type,
            "x-upsert": "true",
        },
        method="POST",
    )
    with urllib.request.urlopen(upload_req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _parse_positive_number(raw_val: str):
    if not raw_val:
        return None
    m = re.search(r"([0-9]+(?:\.[0-9]+)?)", str(raw_val))
    if not m:
        return None
    try:
        num = float(m.group(1))
        if num > 0:
            return int(num) if num.is_integer() else num
    except Exception:
        return None
    return None


def _supabase_patch_finished_good(
    fg_id: str,
    unit_id: str,
    pdf_url: str,
    generated_at: int,
    extra_specs: dict | None = None,
):
    import urllib.parse
    base = PLANT_SUPABASE_URL.rstrip("/")
    rows = _supabase_get(f"finished_goods?id=eq.{urllib.parse.quote(fg_id, safe='')}&select=id,unitMetadata,unit_metadata")
    if not rows:
        return False
    row = rows[0]
    meta = dict(row.get("unitMetadata") or row.get("unit_metadata") or {})
    unit_entry = dict(meta.get(unit_id) or {})
    unit_entry["reportPdfUrl"] = pdf_url
    unit_entry["reportGeneratedAt"] = generated_at
    if extra_specs:
        manual_override = unit_entry.get("specsSource") == "manual"
        for k, v in extra_specs.items():
            if v is not None and (not manual_override or not unit_entry.get(k)):
                unit_entry[k] = v
        if not manual_override and any(v is not None for v in extra_specs.values()):
            unit_entry["specsSource"] = "report"
            unit_entry.setdefault("itemType", "Battery")
    meta[unit_id] = unit_entry

    patch_req = urllib.request.Request(
        f"{base}/rest/v1/finished_goods?id=eq.{urllib.parse.quote(fg_id, safe='')}",
        data=json.dumps({"unitMetadata": meta, "unit_metadata": meta}).encode("utf-8"),
        headers={
            "apikey": PLANT_SUPABASE_SERVICE_KEY,
            "Authorization": f"Bearer {PLANT_SUPABASE_SERVICE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
        method="PATCH",
    )
    with urllib.request.urlopen(patch_req, timeout=15):
        return True


@app.post("/api/save-report-pdf")
async def save_report_pdf(
    request: Request,
    unitId: str = "",
    fileName: str = "",
    fgId: str = "",
    voltage: str = "",
    capacity: str = "",
    energy: str = "",
    weight: str = "",
    chemistry: str = "",
    documentType: str = "report",
):
    import re
    import time

    pdf_bytes = await request.body()
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Empty PDF payload")

    is_datasheet = (documentType or "").strip().lower() == "datasheet"
    raw_id = (unitId or fileName or "").strip()
    raw_id = re.sub(r"\.(xlsx|xls|csv|pdf)$", "", raw_id, flags=re.I).strip()
    if is_datasheet:
        canonical_id = re.sub(r"[^a-zA-Z0-9._-]", "_", raw_id) or f"datasheet_{int(time.time())}"
        bucket = "datasheets"
    else:
        canonical_id = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_id) or f"report_{int(time.time())}"
        bucket = "battery-reports"
    object_path = f"{canonical_id}.pdf"

    extra_specs = {
        "voltage": _parse_positive_number(voltage),
        "capacity": _parse_positive_number(capacity),
        "energyWh": _parse_positive_number(energy),
        "weight": _parse_positive_number(weight),
        "chemistry": chemistry.strip().upper() if chemistry and chemistry.strip().upper() in ("LFP", "NMC") else None,
    }

    try:
        _supabase_storage_upload(bucket, object_path, pdf_bytes, "application/pdf")
        public_url = f"{PLANT_SUPABASE_URL.rstrip('/')}/storage/v1/object/public/{bucket}/{object_path}"
        generated_at = int(time.time() * 1000)

        resolved_fg_id = (fgId or "").strip()
        resolved_unit_id = (unitId or "").strip()
        if not is_datasheet and not resolved_fg_id and raw_id:
            trace = get_unit_traceability(raw_id)
            if trace.get("found"):
                resolved_fg_id = str(trace.get("finishedGoodId") or "")
                resolved_unit_id = str(trace.get("unitId") or resolved_unit_id)

        linked = False
        if not is_datasheet and resolved_fg_id and resolved_unit_id:
            try:
                linked = _supabase_patch_finished_good(
                    resolved_fg_id,
                    resolved_unit_id,
                    public_url,
                    generated_at,
                    extra_specs=extra_specs,
                )
            except Exception as patch_err:
                print(f"Warning: could not patch finished_goods metadata: {patch_err}")

        return {
            "success": True,
            "pdfUrl": public_url,
            "unitId": resolved_unit_id or canonical_id,
            "finishedGoodId": resolved_fg_id,
            "linkedToFinishedGood": linked,
            "sizeBytes": len(pdf_bytes),
        }
    except Exception as e:
        print(f"Error saving report PDF: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to store report PDF: {str(e)}")


class ComparisonWhatsAppNotification(BaseModel):
    customer_name: Optional[str] = ""
    phone_number: Optional[str] = ""
    company_name: str
    voltage: float
    capacity: float
    buying_cost: float
    quantity: int = 1
    their_warranty_years: Optional[float] = None
    chemistry: str = "LFP"
    dc_total_cost: int
    dc_warranty_years: int
    dc_cost_per_year: int
    their_cost_per_year: Optional[int] = None


@app.post("/api/notify-whatsapp-comparison")
def notify_whatsapp_comparison(data: ComparisonWhatsAppNotification):
    access_token = os.environ.get("WHATSAPP_ACCESS_TOKEN")
    phone_number_id = os.environ.get("WHATSAPP_PHONE_NUMBER_ID")
    target_phone = "918956340980"

    if not access_token or not phone_number_id:
        print("Warning: WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is not set.")
        return {"status": "skipped", "reason": "WhatsApp bot credentials not configured"}

    their_warranty = (
        f"{data.their_warranty_years:g} yrs"
        if data.their_warranty_years and data.their_warranty_years > 0
        else "Unknown"
    )
    their_per_yr = f"Rs. {data.their_cost_per_year:,}/yr" if data.their_cost_per_year else "N/A"
    their_total = int(round(data.buying_cost * data.quantity))

    text_body = (
        "⚡ *New Battery Comparison Lead*\n"
        f"*Company:* {data.company_name}\n"
        f"*Customer:* {data.customer_name or 'N/A'}\n"
        f"*Phone:* {data.phone_number or 'N/A'}\n"
        f"*Pack:* {data.voltage:g}V {data.capacity:g}Ah × {data.quantity} ({data.chemistry})\n\n"
        f"🔴 *Their Battery:* Rs. {their_total:,} ({their_warranty}, {their_per_yr})\n"
        f"🟢 *DC Energy:* Rs. {data.dc_total_cost:,} + GST ({data.dc_warranty_years} yrs, Rs. {data.dc_cost_per_year:,}/yr)"
    )

    url = f"https://graph.facebook.com/v19.0/{phone_number_id}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "to": target_phone,
        "type": "text",
        "text": {"body": text_body},
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {access_token}",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            return {"status": "success", "code": response.getcode()}
    except Exception as e:
        print(f"WhatsApp DC Bot notify error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to send WhatsApp notification: {str(e)}")


COMPARE_OG_TITLE = "🔋 Stop Replacing Your Battery Every 2 Years!"
COMPARE_OG_DESCRIPTION = "Compare your yearly battery cost vs DC Energy (6-Yr Warranty) in 10 sec →"
COMPARE_OG_IMAGE = "https://support.cnergy.co.in/og-compare.jpg?v=3"


@app.get("/compare", response_class=HTMLResponse)
@app.get("/api/compare-meta", response_class=HTMLResponse)
def compare_meta():
    html = f"""<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="https://support.cnergy.co.in/favicon.png" />
    <title>{COMPARE_OG_TITLE}</title>
    <meta name="description" content="{COMPARE_OG_DESCRIPTION}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="DC Energy" />
    <meta property="og:url" content="https://support.cnergy.co.in/compare" />
    <meta property="og:title" content="{COMPARE_OG_TITLE}" />
    <meta property="og:description" content="{COMPARE_OG_DESCRIPTION}" />
    <meta property="og:image" content="{COMPARE_OG_IMAGE}" />
    <meta property="og:image:secure_url" content="{COMPARE_OG_IMAGE}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1024" />
    <meta property="og:image:height" content="1024" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{COMPARE_OG_TITLE}" />
    <meta name="twitter:description" content="{COMPARE_OG_DESCRIPTION}" />
    <meta name="twitter:image" content="{COMPARE_OG_IMAGE}" />
  </head>
  <body></body>
</html>"""
    return HTMLResponse(content=html, status_code=200)


@app.get("/api/proxy-image")
def proxy_image(url: str):
    target = (url or "").strip()
    if not (target.startswith("http://") or target.startswith("https://")):
        raise HTTPException(status_code=400, detail="Invalid image URL")

    req = urllib.request.Request(
        target,
        headers={"User-Agent": "Mozilla/5.0 (compatible; DCEnergyBot/1.0)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            content_type = resp.headers.get("Content-Type", "image/png")
            if not content_type.startswith("image/"):
                content_type = "image/png"
            data = resp.read()
            return Response(
                content=data,
                media_type=content_type,
                headers={
                    "Access-Control-Allow-Origin": "*",
                    "Cache-Control": "public, max-age=3600",
                },
            )
    except Exception as e:
        print(f"Image proxy error for {target}: {str(e)}")
        raise HTTPException(status_code=502, detail=f"Failed to fetch image: {str(e)}")
