import os
import json
import time
import random
import urllib.parse
from datetime import datetime, timezone
import requests
from bs4 import BeautifulSoup
from supabase import create_client
from google import genai
from playwright.sync_api import sync_playwright

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_KEY"]
GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
GREEN_ID = os.environ["GREEN_ID"]
GREEN_TOKEN = os.environ["GREEN_TOKEN"]

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
ai_client = genai.Client(api_key=GEMINI_API_KEY)

def send_whatsapp(phone: str, text: str):
    if not phone:
        return
    clean_phone = "".join(c for c in phone if c.isdigit())
    if clean_phone.startswith("0"):
        clean_phone = "9" + clean_phone
    elif not clean_phone.startswith("90") and len(clean_phone) == 10:
        clean_phone = "90" + clean_phone

    url = f"https://7107.api.greenapi.com/waInstance{GREEN_ID}/sendMessage/{GREEN_TOKEN}"
    payload = {"chatId": f"{clean_phone}@c.us", "message": text}
    try:
        res = requests.post(url, json=payload, timeout=20)
        print(f"WhatsApp yanıtı ({clean_phone}): {res.status_code}")
        time.sleep(2)
    except Exception as e:
        print(f"WhatsApp gönderim hatası ({clean_phone}): {e}")

def parse_tr_price(raw_text: str) -> float:
    cleaned = raw_text.replace("TL", "").replace("₺", "").strip()
    if "," in cleaned and "." in cleaned:
        cleaned = cleaned.replace(".", "").replace(",", ".")
    elif "," in cleaned:
        cleaned = cleaned.replace(",", ".")
    elif "." in cleaned:
        parts = cleaned.split(".")
        if len(parts[-1]) == 3:
            cleaned = cleaned.replace(".", "")
    digits = "".join(c for c in cleaned if c.isdigit() or c == ".")
    return float(digits) if digits else 0.0

def scrape_akakce(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.akakce.com/arama/?q={urllib.parse.quote(keyword)}"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.5, 4.0))
        items = page.query_selector_all("ul#APL > li")[:5]
        for item in items:
            title_el = item.query_selector("h3.pn_v8")
            price_el = item.query_selector("span.pt_v8")
            link_el = item.query_selector("a.pw_v8")
            if title_el and price_el and link_el:
                title = title_el.inner_text().strip()
                price = parse_tr_price(price_el.inner_text())
                href = link_el.get_attribute("href")
                full_url = f"https://www.akakce.com{href}" if href.startswith("/") else href
                results.append({"title": title, "price": price, "url": full_url, "source": "Akakçe"})
    except Exception as e:
        print(f"Akakçe hatası: {e}")
    return results

def scrape_donanimarsivi(keyword: str):
    results = []
    try:
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        res = requests.get("https://forum.donanimarsivi.com/forumlar/sicak-firsatlar.261/", headers=headers, timeout=15)
        soup = BeautifulSoup(res.text, "html.parser")
        for thread in soup.select(".structItem--thread")[:15]:
            title_el = thread.select_one(".structItem-title a")
            if title_el:
                title = title_el.get_text(strip=True)
                if keyword.lower() in title.lower():
                    href = title_el["href"]
                    full_url = f"https://forum.donanimarsivi.com{href}"
                    results.append({"title": title, "price": 0, "url": full_url, "source": "DA Sıcak Fırsatlar"})
    except Exception as e:
        print(f"DA Forum hatası: {e}")
    return results

def scrape_amazon(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.amazon.com.tr/s?k={urllib.parse.quote(keyword)}&s=price-asc-rank"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.5, 4.5))
        items = page.query_selector_all("div[data-component-type='s-search-result']")[:5]
        for item in items:
            title_el = item.query_selector("h2 span")
            price_el = item.query_selector("span.a-price > span.a-offscreen")
            link_el = item.query_selector("h2 a")
            if title_el and price_el and link_el:
                title = title_el.inner_text().strip()
                price = parse_tr_price(price_el.inner_text())
                href = link_el.get_attribute("href")
                clean_href = href.split("?")[0]
                full_url = f"https://www.amazon.com.tr{clean_href}" if clean_href.startswith("/") else clean_href
                results.append({"title": title, "price": price, "url": full_url, "source": "Amazon TR"})
    except Exception as e:
        print(f"Amazon TR hatası: {e}")
    return results

def scrape_trendyol(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.trendyol.com/sr?q={urllib.parse.quote(keyword)}&sst=PRICE_BY_ASC"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.5, 4.5))
        items = page.query_selector_all("div.p-card-wrppr")[:5]
        for item in items:
            title_el = item.query_selector("span.prdct-desc-cntnr-name")
            brand_el = item.query_selector("span.prdct-desc-cntnr-ttl")
            price_el = item.query_selector("div.prc-box-dscntd")
            link_el = item.query_selector("a")
            if title_el and price_el and link_el:
                brand = brand_el.inner_text().strip() if brand_el else ""
                title = f"{brand} {title_el.inner_text().strip()}".strip()
                price = parse_tr_price(price_el.inner_text())
                href = link_el.get_attribute("href")
                clean_href = href.split("?")[0]
                full_url = f"https://www.trendyol.com{clean_href}" if clean_href.startswith("/") else clean_href
                results.append({"title": title, "price": price, "url": full_url, "source": "Trendyol"})
    except Exception as e:
        print(f"Trendyol hatası: {e}")
    return results

def scrape_hepsiburada(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.hepsiburada.com/ara?q={urllib.parse.quote(keyword)}&siralama=artanfiyat"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(3.0, 5.0))
        items = page.query_selector_all("li[id^='i']")[:5]
        for item in items:
            title_el = item.query_selector("h3[data-test-id='product-card-name']")
            price_el = item.query_selector("div[data-test-id='price-current-price']")
            link_el = item.query_selector("a")
            if title_el and price_el and link_el:
                title = title_el.inner_text().strip()
                price = parse_tr_price(price_el.inner_text())
                href = link_el.get_attribute("href")
                clean_href = href.split("?")[0]
                full_url = f"https://www.hepsiburada.com{clean_href}" if clean_href.startswith("/") else clean_href
                results.append({"title": title, "price": price, "url": full_url, "source": "Hepsiburada"})
    except Exception as e:
        print(f"Hepsiburada hatası: {e}")
    return results

def verify_with_gemini(keyword: str, max_price, item: dict) -> dict:
    prompt = f"""
    Kullanıcı şu ürünü arıyor: "{keyword}" (Maksimum bütçe: {max_price if max_price else 'Belirtilmedi'} TL).
    Bulunan ilan:
    - Başlık: {item['title']}
    - Fiyat: {item['price']} TL
    - Kaynak: {item['source']}

    Görevin:
    1. Kullanıcı telefon/cihaz veya ana ürün arıyorsa ama bulunan ürün kılıf, ekran koruyucu, şarj kablosu, boş kutu veya yedek parça ise REDDET.
    2. Maksimum bütçe belirtilmişse ve fiyat (0 hariç) bütçenin üzerindeyse REDDET.
    3. Gerçekten ilgili bir ürün/fırsat ise ONAYLA ve kısa bir Türkçe yorum yaz.

    Sadece şu JSON formatında yanıt ver:
    {{"is_valid": true/false, "reason": "kısa açıklama"}}
    """
    try:
        response = ai_client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        clean_json = response.text.replace("```json", "").replace("```", "").strip()
        return json.loads(clean_json)
    except Exception:
        return {"is_valid": False, "reason": "AI hatası"}

def main():
    now = datetime.now(timezone.utc)
    response = supabase.table("trackers").select("*, profiles(whatsapp_phone)").eq("is_active", True).execute()
    trackers = response.data or []
    
    due_trackers = []
    for t in trackers:
        last_run = datetime.fromisoformat(t["last_run_at"].replace("Z", "+00:00"))
        diff_minutes = (now - last_run).total_seconds() / 60
        if diff_minutes >= t["interval_minutes"]:
            due_trackers.append(t)

    if not due_trackers:
        print("Taranacak kural yok.")
        return

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled"]
        )
        context = browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            locale="tr-TR"
        )
        page = context.new_page()
        page.add_init_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")

        search_cache = {}

        for t in due_trackers:
            kw = t["keyword"]
            sources = t.get("sources") or ["akakce", "donanimarsivi", "amazon", "trendyol", "hepsiburada"]
            profile = t.get("profiles") or {}
            wa_phone = profile.get("whatsapp_phone")
            
            candidates = []
            source_map = {
                "akakce": lambda: scrape_akakce(page, kw),
                "donanimarsivi": lambda: scrape_donanimarsivi(kw),
                "amazon": lambda: scrape_amazon(page, kw),
                "trendyol": lambda: scrape_trendyol(page, kw),
                "hepsiburada": lambda: scrape_hepsiburada(page, kw),
            }

            for src in sources:
                if src in source_map:
                    cache_key = f"{src}:{kw.lower()}"
                    if cache_key not in search_cache:
                        search_cache[cache_key] = source_map[src]()
                    candidates.extend(search_cache[cache_key])

            for item in candidates:
                exists = supabase.table("found_deals").select("id").eq("tracker_id", t["id"]).eq("product_url", item["url"]).execute()
                if exists.data:
                    continue

                ai_check = verify_with_gemini(kw, t.get("max_price"), item)
                if ai_check.get("is_valid"):
                    supabase.table("found_deals").insert({
                        "tracker_id": t["id"],
                        "user_id": t["user_id"],
                        "title": item["title"],
                        "price": item["price"],
                        "product_url": item["url"],
                        "ai_reason": ai_check.get("reason", "")
                    }).execute()

                    price_str = f"{item['price']:,.0f} TL" if item["price"] > 0 else "Forum Konusu"
                    msg = (
                        f"🔥 *FIRSAT YAKALANDI!*\n\n"
                        f"🔎 *Arama:* {kw}\n"
                        f"📦 *Ürün:* {item['title']}\n"
                        f"💰 *Fiyat:* {price_str}\n"
                        f"🏪 *Kaynak:* {item['source']}\n"
                        f"🤖 *AI Notu:* {ai_check.get('reason')}\n\n"
                        f"👉 {item['url']}"
                    )
                    send_whatsapp(wa_phone, msg)

            supabase.table("trackers").update({"last_run_at": now.isoformat()}).eq("id", t["id"]).execute()

        browser.close()

if __name__ == "__main__":
    main()
