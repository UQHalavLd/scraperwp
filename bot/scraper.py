import os
import re
import json
import time
import random
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
import requests
from curl_cffi import requests as cffi_requests
from bs4 import BeautifulSoup
from supabase import create_client
from google import genai
from playwright.sync_api import sync_playwright

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_KEY"]
GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
GREEN_ID = os.environ["GREEN_ID"]
GREEN_TOKEN = os.environ["GREEN_TOKEN"]

MAX_NOTIFICATIONS_PER_TRACKER = 2  # Aynı kural için tek seferde en fazla 2 bildirim (spam önleme)

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
ai_client = genai.Client(api_key=GEMINI_API_KEY)


def send_whatsapp(phone: str, text: str):
    if not phone:
        print("WhatsApp numarası tanımlı değil, mesaj gönderilmedi.")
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
    if not raw_text:
        return 0.0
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
    try:
        return float(digits) if digits else 0.0
    except ValueError:
        return 0.0


def normalize_url(base: str, href: str | None) -> str:
    if not href:
        return ""
    clean = href.strip()
    if clean.startswith("//"):
        return f"https:{clean}"
    if clean.startswith("/"):
        return f"{base}{clean}"
    return clean


def scrape_akakce(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.akakce.com/arama/?q={urllib.parse.quote(keyword)}"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.0, 3.5))
        items = page.query_selector_all("ul#APL > li")[:6]
        if not items:
            items = page.query_selector_all("ul.pl_v8 > li")[:6]
        for item in items:
            title_el = item.query_selector("h3.pn_v8") or item.query_selector("h3")
            price_el = item.query_selector("span.pt_v8") or item.query_selector("span[class*='pt_']")
            link_el = item.query_selector("a.pw_v8") or item.query_selector("a")
            seller_el = item.query_selector("span.v_v8") or item.query_selector("span[class*='v_']")
            if title_el and price_el and link_el:
                title = title_el.inner_text().strip()
                price = parse_tr_price(price_el.inner_text())
                seller = seller_el.inner_text().strip() if seller_el else "Akakçe Satıcısı"
                full_url = normalize_url("https://www.akakce.com", link_el.get_attribute("href"))
                if title and price > 0 and full_url:
                    results.append({
                        "title": title,
                        "price": price,
                        "url": full_url,
                        "source": "Akakçe",
                        "seller": seller,
                    })
    except Exception as e:
        print(f"Akakçe hatası ({keyword}): {e}")
    return results


USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
]

DEFAULT_HEADERS = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cache-Control": "no-cache",
}


_DA_AMOUNT = r"\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?"
_DA_PRICE_RE = re.compile(
    rf"(?<![\w])(?:(?:₺|TL|TRY)\s*({_DA_AMOUNT})|({_DA_AMOUNT})\s*(?:TL|TRY|₺)|({_DA_AMOUNT})\s*[Kk])",
    re.IGNORECASE,
)


def extract_da_price(text: str) -> float:
    """deal-watcher mantığıyla forum başlığından TL/TRY/₺/K fiyatını çıkarır."""
    for match in _DA_PRICE_RE.finditer(text or ""):
        raw = match.group(1) or match.group(2) or match.group(3)
        if not raw:
            continue
        if match.group(3):
            try:
                return round(float(raw.replace(",", ".")) * 1000.0, 2)
            except ValueError:
                continue
        val = parse_tr_price(raw)
        if val > 0:
            return val
    return 0.0


def scrape_donanimarsivi(keyword: str):
    """Google News RSS üzerinden Donanım Arşivi Sıcak Fırsatlar konularını tarar."""
    results = []
    query = f'site:forum.donanimarsivi.com "{keyword}" when:2d'
    rss_url = f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&hl=tr&gl=TR&ceid=TR:tr"
    try:
        res = cffi_requests.get(rss_url, impersonate="chrome124", timeout=15)
        if res.status_code == 200:
            root = ET.fromstring(res.text)
            for item in root.findall(".//item")[:8]:
                title_el = item.find("title")
                link_el = item.find("link")
                if title_el is not None and link_el is not None and title_el.text and link_el.text:
                    title = title_el.text.replace(" - Donanım Arşivi Forum", "").strip()
                    price = extract_da_price(title)
                    results.append({
                        "title": title,
                        "price": price,
                        "url": link_el.text.strip(),
                        "source": "DA Sıcak Fırsatlar",
                    })
    except Exception as e:
        print(f"DA RSS hatası ({keyword}): {e}")
    return results


def scrape_donanimhaber(keyword: str):
    """Google News RSS üzerinden DonanımHaber Sıcak Fırsatlar konularını tarar."""
    results = []
    query = f'site:forum.donanimhaber.com "{keyword}" when:2d'
    rss_url = f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&hl=tr&gl=TR&ceid=TR:tr"
    try:
        res = cffi_requests.get(rss_url, impersonate="chrome124", timeout=15)
        if res.status_code == 200:
            root = ET.fromstring(res.text)
            for item in root.findall(".//item")[:8]:
                title_el = item.find("title")
                link_el = item.find("link")
                if title_el is not None and link_el is not None and title_el.text and link_el.text:
                    title = title_el.text.replace(" - DonanımHaber Forum", "").strip()
                    price = extract_da_price(title)
                    results.append({
                        "title": title,
                        "price": price,
                        "url": link_el.text.strip(),
                        "source": "DH Sıcak Fırsatlar",
                    })
    except Exception as e:
        print(f"DH RSS hatası ({keyword}): {e}")
    return results


def scrape_amazon(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.amazon.com.tr/s?k={urllib.parse.quote(keyword)}&s=price-asc-rank"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.0, 4.0))
        items = page.query_selector_all("div[data-component-type='s-search-result']")[:6]
        for item in items:
            title_el = item.query_selector("h2 span")
            price_el = item.query_selector("span.a-price > span.a-offscreen") or item.query_selector("span.a-price-whole")
            link_el = item.query_selector("h2 a") or item.query_selector("a.a-link-normal")
            if title_el and price_el and link_el:
                title = title_el.inner_text().strip()
                price = parse_tr_price(price_el.inner_text())
                href = link_el.get_attribute("href") or ""
                clean_href = href.split("?")[0]
                full_url = normalize_url("https://www.amazon.com.tr", clean_href)
                if title and price > 0 and full_url:
                    results.append({"title": title, "price": price, "url": full_url, "source": "Amazon TR"})
    except Exception as e:
        print(f"Amazon TR hatası ({keyword}): {e}")
    return results


def extract_last_tl_price(text: str) -> float:
    matches = re.findall(r"(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?)\s*TL", text or "")
    if not matches:
        return 0.0
    return parse_tr_price(matches[-1])


def scrape_trendyol(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.trendyol.com/sr?q={urllib.parse.quote(keyword)}&sst=PRICE_BY_ASC"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.5, 4.0))
        items = page.query_selector_all("a.product-card[href*='-p-']")[:6]
        if not items:
            items = page.query_selector_all("div.p-card-wrppr")[:6]
        for item in items:
            href = item.get_attribute("href")
            if not href:
                link_el = item.query_selector("a")
                href = link_el.get_attribute("href") if link_el else ""
            raw_text = item.inner_text()
            price_el = (
                item.query_selector("div.price-item")
                or item.query_selector("div.prc-box-dscntd")
                or item.query_selector("div.prc-box-orgnl")
            )
            price = parse_tr_price(price_el.inner_text()) if price_el else extract_last_tl_price(raw_text)
            if price == 0:
                price = extract_last_tl_price(raw_text)

            title_el = (
                item.query_selector("span.prdct-desc-cntnr-name")
                or item.query_selector("h3")
                or item.query_selector("[class*='product-name']")
            )
            if title_el:
                brand_el = item.query_selector("span.prdct-desc-cntnr-ttl")
                brand = brand_el.inner_text().strip() if brand_el else ""
                title = f"{brand} {title_el.inner_text().strip()}".strip()
            else:
                lines = [
                    ln.strip()
                    for ln in raw_text.splitlines()
                    if ln.strip() and "TL" not in ln and not ln.strip().isdigit() and len(ln.strip()) > 12
                ]
                title = lines[0] if lines else ""

            clean_href = (href or "").split("?")[0]
            full_url = normalize_url("https://www.trendyol.com", clean_href)
            if title and price > 0 and full_url:
                results.append({"title": title, "price": price, "url": full_url, "source": "Trendyol"})
    except Exception as e:
        print(f"Trendyol hatası ({keyword}): {e}")
    return results


def scrape_hepsiburada(page, keyword: str):
    """Cimri üzerinden Hepsiburada/mağaza fiyatlarını çeker."""
    results = []
    try:
        search_url = f"https://www.cimri.com/arama?q={urllib.parse.quote(keyword)}&sort=price%2Casc"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.5, 4.0))
        items = page.query_selector_all("article")[:6]
        for item in items:
            title_el = item.query_selector("h3")
            link_el = item.query_selector("a")
            if title_el and link_el:
                full_text = item.inner_text()
                price = extract_last_tl_price(full_text)
                if price == 0 and "TL" in full_text:
                    lines = [l.strip() for l in full_text.split("\n") if "TL" in l]
                    price = parse_tr_price(lines[0]) if lines else 0.0
                title = title_el.inner_text().strip()
                href = link_el.get_attribute("href") or ""
                full_url = normalize_url("https://www.cimri.com", href)
                if title and price > 0 and full_url:
                    results.append({
                        "title": title,
                        "price": price,
                        "url": full_url,
                        "source": "Cimri (HB/Trendyol)",
                    })
    except Exception as e:
        print(f"Cimri/HB hatası ({keyword}): {e}")
    return results


def scrape_n11(page, keyword: str):
    results = []
    try:
        search_url = f"https://www.n11.com/arama?q={urllib.parse.quote(keyword)}&srt=PRICE_LOW"
        page.goto(search_url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(random.uniform(2.0, 4.0))
        items = page.query_selector_all("a.product-item[href*='/urun/']")[:6]
        if not items:
            items = page.query_selector_all("li.column div.pro")[:6]
        for item in items:
            href = item.get_attribute("href")
            if not href:
                link_el = item.query_selector("a.plink") or item.query_selector("a")
                href = link_el.get_attribute("href") if link_el else ""
            raw_text = item.inner_text()
            price_el = (
                item.query_selector(".newPrice ins")
                or item.query_selector("span.newPrice")
                or item.query_selector(".priceContainer ins")
            )
            price = parse_tr_price(price_el.inner_text()) if price_el else extract_last_tl_price(raw_text)
            if price == 0:
                price = extract_last_tl_price(raw_text)

            title_el = item.query_selector("h3.productName") or item.query_selector(".productName")
            if title_el and "TL" not in title_el.inner_text():
                title = title_el.inner_text().strip()
            else:
                lines = [
                    ln.strip()
                    for ln in raw_text.splitlines()
                    if ln.strip() and "TL" not in ln and "KARGO" not in ln.upper() and len(ln.strip()) > 8
                ]
                title = lines[0] if lines else (item.get_attribute("title") or "").strip()

            clean_href = (href or "").split("?")[0]
            full_url = normalize_url("https://www.n11.com", clean_href)
            if title and price > 0 and full_url:
                results.append({"title": title, "price": price, "url": full_url, "source": "N11"})
    except Exception as e:
        print(f"N11 hatası ({keyword}): {e}")
    return results


def verify_with_gemini(keyword: str, max_price, item: dict) -> dict:
    seller_info = item.get("seller") or item.get("source") or "Bilinmiyor"
    prompt = f"""
    Kullanıcı şu ürünü arıyor: "{keyword}" (Maksimum bütçe: {max_price if max_price else 'Belirtilmedi'} TL).
    Bulunan ilan:
    - Başlık: {item['title']}
    - Fiyat: {item['price']} TL
    - Kaynak: {item['source']}
    - Satıcı / Mağaza Bilgisi: {seller_info}

    Görevin:
    1. Ürün Uygunluğu: Kullanıcı ana ürün arıyorsa ama bulunan ilan kılıf, ekran koruyucu, şarj kablosu, boş kutu, aksesuar veya yedek parça ise REDDET (is_valid: false).
    2. Bütçe: Maksimum bütçe belirtilmişse ve fiyat (0 hariç) bütçenin üzerindeyse REDDET (is_valid: false).
    3. Satıcı Güvenilirliği: Satıcıyı analiz et (Amazon, Hepsiburada, Trendyol, MediaMarkt, Teknosa, Vatan, yetkili satıcı veya çoklu güvenilir mağaza ise güvenilir say; şüpheli veya alakasız görünüyorsa is_trusted_seller: false ve is_valid: false yap).
    4. İndirim / Fiyat Analizi: Fiyatın güncel piyasa koşullarına göre gerçek bir fırsat olup olmadığını ve yakın zamanda indirim/kampanya beklenip beklenmediğini kısaca değerlendir.

    Sadece şu JSON formatında yanıt ver:
    {{
      "is_valid": true,
      "is_trusted_seller": true,
      "seller": "Satıcı veya mağaza adı",
      "discount_outlook": "Yakın zamanda indirim beklenip beklenmediğine dair 1 cümlelik analiz",
      "reason": "Kısa Türkçe fırsat özeti"
    }}
    """
    try:
        response = ai_client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
        )
        clean_json = response.text.replace("```json", "").replace("```", "").strip()
        return json.loads(clean_json)
    except Exception as e:
        print(f"Gemini doğrulama hatası: {e}")
        return {"is_valid": False, "is_trusted_seller": False, "reason": "AI hatası"}


def main():
    now = datetime.now(timezone.utc)

    # Profilleri çek (numara eşleştirmesi için)
    profiles_res = supabase.table("profiles").select("id, whatsapp_phone").execute()
    profiles_map = {p["id"]: p.get("whatsapp_phone") for p in (profiles_res.data or []) if p.get("id")}
    default_phone = next((p.get("whatsapp_phone") for p in (profiles_res.data or []) if p.get("whatsapp_phone")), None)

    response = supabase.table("trackers").select("*").eq("is_active", True).execute()
    trackers = response.data or []
    print(f"Aktif kural sayısı: {len(trackers)}")

    due_trackers = []
    for t in trackers:
        last_run_raw = t.get("last_run_at")
        if not last_run_raw:
            due_trackers.append(t)
            continue
        try:
            last_run = datetime.fromisoformat(last_run_raw.replace("Z", "+00:00"))
            diff_minutes = (now - last_run).total_seconds() / 60
            interval = t.get("interval_minutes") or 5
            if diff_minutes >= interval:
                due_trackers.append(t)
        except Exception:
            due_trackers.append(t)

    if not due_trackers:
        print("Taranacak kural yok.")
        return

    print(f"Taranacak kural sayısı: {len(due_trackers)}")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
            ],
        )
        context = browser.new_context(
            user_agent=random.choice(USER_AGENTS),
            viewport={"width": 1366, "height": 768},
            locale="tr-TR",
            timezone_id="Europe/Istanbul",
            extra_http_headers={
                "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
            },
        )
        page = context.new_page()
        page.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', {get: () => undefined}); window.chrome = { runtime: {} };"
        )
        page.route(
            "**/*.{png,jpg,jpeg,gif,svg,webp,woff,woff2,ttf,eot,ico,mp4,mp3}",
            lambda route: route.abort(),
        )

        search_cache = {}

        for t in due_trackers:
            kw = t["keyword"]
            max_price = t.get("max_price")
            sources = t.get("sources") or ["akakce", "donanimarsivi", "donanimhaber", "amazon", "trendyol", "hepsiburada", "n11"]
            wa_phone = profiles_map.get(t.get("user_id")) or default_phone

            candidates = []
            source_map = {
                "akakce": lambda: scrape_akakce(page, kw),
                "donanimarsivi": lambda: scrape_donanimarsivi(kw),
                "donanimhaber": lambda: scrape_donanimhaber(kw),
                "amazon": lambda: scrape_amazon(page, kw),
                "trendyol": lambda: scrape_trendyol(page, kw),
                "hepsiburada": lambda: scrape_hepsiburada(page, kw),
                "n11": lambda: scrape_n11(page, kw),
            }

            for src in sources:
                if src in source_map:
                    cache_key = f"{src}:{kw.lower()}"
                    if cache_key not in search_cache:
                        search_cache[cache_key] = source_map[src]()
                    found_items = search_cache[cache_key]
                    print(f"[{kw}] {src}: {len(found_items)} ürün bulundu")
                    candidates.extend(found_items)

            # En ucuz fiyatlı ürünleri öne al (spam yerine en iyi fırsatları seç)
            candidates.sort(key=lambda x: (x["price"] <= 0, x["price"]))
            sent_count = 0

            for item in candidates:
                if sent_count >= MAX_NOTIFICATIONS_PER_TRACKER:
                    break

                if max_price and item["price"] > 0 and item["price"] > float(max_price):
                    continue

                exists = (
                    supabase.table("found_deals")
                    .select("id")
                    .eq("tracker_id", t["id"])
                    .eq("product_url", item["url"])
                    .execute()
                )
                if exists.data:
                    continue

                ai_check = verify_with_gemini(kw, max_price, item)
                if ai_check.get("is_valid") and ai_check.get("is_trusted_seller", True):
                    seller_name = ai_check.get("seller") or item.get("seller") or item["source"]
                    outlook = ai_check.get("discount_outlook") or ""
                    reason = ai_check.get("reason") or ""
                    combined_reason = f"Satıcı: {seller_name} | {outlook} — {reason}".strip(" —|")

                    supabase.table("found_deals").insert({
                        "tracker_id": t["id"],
                        "user_id": t.get("user_id"),
                        "title": item["title"],
                        "keyword": kw,
                        "price": item["price"],
                        "product_url": item["url"],
                        "source": item["source"],
                        "ai_reason": combined_reason,
                    }).execute()

                    price_str = f"{item['price']:,.0f} TL" if item["price"] > 0 else "Forum Konusu"
                    msg = (
                        f"🔥 *FIRSAT YAKALANDI!*\n\n"
                        f"🔎 *Arama:* {kw}\n"
                        f"📦 *Ürün:* {item['title']}\n"
                        f"💰 *Fiyat:* {price_str}\n"
                        f"🏪 *Kaynak:* {item['source']}\n"
                        f"🛡️ *Satıcı:* {seller_name} (Güvenilir)\n"
                        f"📉 *İndirim Analizi:* {outlook}\n"
                        f"🤖 *AI Notu:* {reason}\n\n"
                        f"👉 {item['url']}"
                    )
                    send_whatsapp(wa_phone, msg)
                    sent_count += 1

            try:
                supabase.table("trackers").update({"last_run_at": now.isoformat()}).eq("id", t["id"]).execute()
            except Exception as e:
                print(f"last_run_at güncellenemedi ({t['id']}): {e}")

        browser.close()


if __name__ == "__main__":
    main()
