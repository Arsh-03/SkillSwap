from datetime import datetime, timedelta, timezone
from typing import AsyncGenerator

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.models.models import Base, ChatMessage, ChatThread, MenuItem, Shop, Sprint
from app.services.gemini_pool import build_deterministic_requirements_md

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    future=True,
    poolclass=NullPool if settings.DATABASE_URL.startswith("sqlite") else None,
)
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

REQUIRED_SHOP_COLUMNS = {
    "owner_user_id",
    "latitude",
    "longitude",
    "requirements_md",
    "brochure_name",
    "photo_url",
    "radius_km_stage",
    "posted_hours_ago",
}


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session."""
    async with AsyncSessionLocal() as session:
        yield session


async def _ensure_v2_schema() -> None:
    """Drop and recreate SQLite tables if legacy v1 schema is missing v2 columns."""
    async with engine.begin() as conn:
        if settings.DATABASE_URL.startswith("sqlite"):
            res = await conn.execute(text("SELECT name FROM sqlite_master WHERE type='table' AND name='shops'"))
            has_shops = res.scalar_one_or_none() is not None
            if has_shops:
                cols_res = await conn.execute(text("PRAGMA table_info(shops)"))
                existing_cols = {row[1] for row in cols_res.fetchall()}
                if not REQUIRED_SHOP_COLUMNS.issubset(existing_cols):
                    await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)


async def init_db_and_seed() -> None:
    """Create tables if needed and seed initial Belagavi / KLS GIT shops if empty."""
    await _ensure_v2_schema()

    async with AsyncSessionLocal() as session:
        existing = await session.execute(select(Shop.id).limit(1))
        if existing.scalar_one_or_none() is not None:
            return

        now = datetime.now(timezone.utc)

        # 1. Annapurna Darshini [live]
        s1_items = [
            {"name": "Idli Vada", "local_name": "ಇಡ್ಲಿ ವಡಾ", "price_inr": 35, "category": "Breakfast", "in_stock": True, "is_popular": True},
            {"name": "Masala Dosa", "local_name": "ಮಸಾಲೆ ದೋಸೆ", "price_inr": 55, "category": "Breakfast", "in_stock": True, "is_popular": True},
            {"name": "Set Dosa", "local_name": "ಸೆಟ್ ದೋಸೆ", "price_inr": 50, "category": "Breakfast", "in_stock": True, "is_popular": False},
            {"name": "Filter Coffee", "local_name": "ಫಿಲ್ಟರ್ ಕಾಫಿ", "price_inr": 20, "category": "Beverages", "in_stock": True, "is_popular": True},
        ]
        s1_transcript = "Idli Vada 35 rupees, Masala Dosa 55 rupees, Set Dosa 50 rupees, Filter Coffee 20 rupees, open 7 AM to 9:30 PM"
        shop_1 = Shop(
            slug="annapurna-darshini",
            name="Annapurna Darshini",
            category="food_stall",
            owner_name="Ramesh Shetty",
            whatsapp_number="+919845012345",
            upi_id="ramesh@okaxis",
            language="kn",
            location_area="Near KLS GIT Gate, Udyambag, Belagavi",
            distance_km=0.2,
            latitude=15.8147,
            longitude=74.4875,
            timings="7:00 AM - 9:30 PM",
            voice_transcript=s1_transcript,
            requirements_md=build_deterministic_requirements_md(
                "Annapurna Darshini", "food_stall", "Ramesh Shetty",
                "Near KLS GIT Gate, Udyambag, Belagavi", 15.8147, 74.4875,
                "kn", s1_transcript, "darshini_board.jpg", s1_items,
            ),
            brochure_name="darshini_board.jpg",
            photo_url="https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=800",
            radius_km_stage=2,
            posted_hours_ago=36,
            status="live",
        )
        session.add(shop_1)
        await session.flush()

        for item in s1_items:
            session.add(MenuItem(shop_id=shop_1.id, **item))

        session.add(
            Sprint(
                shop_id=shop_1.id,
                team_name="Matrix",
                student_1_name="MuhammadMaaz Kole",
                student_1_github="maazkole",
                student_2_name="Rashmi Ramesh Jiddi",
                student_2_github="rashmijiddi",
                tasks_json=[
                    {"id": "t1", "title": "Verify menu item prices with vendor", "done": True},
                    {"id": "t2", "title": "Test WhatsApp order & UPI QR flow", "done": True},
                    {"id": "t3", "title": "Print & deliver counter QR poster", "done": True},
                ],
                status="completed",
                badge_hash="gh-badge-annapurna-9f2a1c",
                claimed_at=now - timedelta(hours=36),
                completed_at=now - timedelta(hours=4),
            )
        )
        chat_1 = ChatThread(
            shop_id=shop_1.id,
            student_name="MuhammadMaaz Kole",
            student_github="maazkole",
            student_college="KLS Gogte Institute of Technology, Belagavi",
            student_distance_km=0.2,
            student_shipped_count=2,
            status="awarded",
            contract_status="signed",
            agreed_price_inr=600,
            agreed_deadline="24 hours",
            vendor_signed=True,
            student_signed=True,
            contract_md="# SkillSwap Street Micro-Contract\n\n- **Vendor:** Ramesh Shetty (Annapurna Darshini)\n- **Student:** `@maazkole`\n- **Stipend:** ₹600\n- **Deadline:** 24 hours",
        )
        session.add(chat_1)
        await session.flush()
        session.add_all([
            ChatMessage(chat_id=chat_1.id, sender_role="student", content="Namaste Ramesh ji! I can build your digital menu & QR poster for ₹600 within 24 hours."),
            ChatMessage(chat_id=chat_1.id, sender_role="vendor", content="Deal! Please verify Idli Vada and Masala Dosa rates."),
            ChatMessage(chat_id=chat_1.id, sender_role="ai_cofounder", content="Micro-Contract signed by both parties! Storefront is now LIVE."),
        ])

        # 2. Shri Ganesh Tailors [sprint_active, 2 active concurrent student chats]
        s2_items = [
            {"name": "Pant Alteration", "local_name": "पँट अल्टरेशन", "price_inr": 80, "category": "Alterations", "in_stock": True, "is_popular": True},
            {"name": "Blouse Stitching", "local_name": "ब्लाउज शिलाई", "price_inr": 350, "category": "Stitching", "in_stock": True, "is_popular": True},
            {"name": "Kurta Fitting", "local_name": "कुर्ता फिटिंग", "price_inr": 150, "category": "Alterations", "in_stock": True, "is_popular": False},
        ]
        s2_transcript = "Pant Alteration 80 rupees, Blouse Stitching 350 rupees, Kurta Fitting 150 rupees"
        shop_2 = Shop(
            slug="shri-ganesh-tailors",
            name="Shri Ganesh Tailors",
            category="tailor",
            owner_name="Ganesh Kulkarni",
            whatsapp_number="+919845123456",
            upi_id="ganeshtailor@ybl",
            language="mr",
            location_area="Khanapur Road, Tilakwadi, Belagavi",
            distance_km=2.8,
            latitude=15.8321,
            longitude=74.5012,
            timings="9:30 AM - 8:30 PM",
            voice_transcript=s2_transcript,
            requirements_md=build_deterministic_requirements_md(
                "Shri Ganesh Tailors", "tailor", "Ganesh Kulkarni",
                "Khanapur Road, Tilakwadi, Belagavi", 15.8321, 74.5012,
                "mr", s2_transcript, "tailor_rate_card.pdf", s2_items,
            ),
            brochure_name="tailor_rate_card.pdf",
            photo_url="https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=800",
            radius_km_stage=5,
            posted_hours_ago=10,
            status="sprint_active",
        )
        session.add(shop_2)
        await session.flush()

        for item in s2_items:
            session.add(MenuItem(shop_id=shop_2.id, **item))

        session.add(
            Sprint(
                shop_id=shop_2.id,
                team_name="Belagavi Builders",
                student_1_name="Aarav Deshpande",
                student_1_github="aaravd-git",
                student_2_name="Sneha Patil",
                student_2_github="snehapatil",
                tasks_json=[
                    {"id": "t1", "title": "Verify alteration & stitching rates", "done": True},
                    {"id": "t2", "title": "Test WhatsApp measurement booking flow", "done": False},
                    {"id": "t3", "title": "Print & deliver counter QR poster", "done": False},
                ],
                status="claimed",
                claimed_at=now - timedelta(hours=10),
            )
        )
        chat_2a = ChatThread(
            shop_id=shop_2.id,
            student_name="Aarav Deshpande",
            student_github="aaravd-git",
            student_college="KLS Gogte Institute of Technology, Belagavi",
            student_distance_km=1.4,
            student_shipped_count=1,
            status="active",
            contract_status="none",
        )
        chat_2b = ChatThread(
            shop_id=shop_2.id,
            student_name="Sneha Patil",
            student_github="snehapatil",
            student_college="KLS Gogte Institute of Technology, Belagavi",
            student_distance_km=2.1,
            student_shipped_count=2,
            status="active",
            contract_status="none",
        )
        session.add_all([chat_2a, chat_2b])
        await session.flush()
        session.add_all([
            ChatMessage(chat_id=chat_2a.id, sender_role="student", content="Namaste Ganesh kaka! I can set up your WhatsApp measurement booking page."),
            ChatMessage(chat_id=chat_2b.id, sender_role="student", content="Hello! I live in Tilakwadi and can visit your shop today evening."),
        ])

        # 3. Mahalaxmi Chai & Snacks [scaffolded / open for swipe]
        s3_items = [
            {"name": "Cutting Chai", "local_name": "कटिंग चाय", "price_inr": 12, "category": "Beverages", "in_stock": True, "is_popular": True},
            {"name": "Bun Maska", "local_name": "बन मस्का", "price_inr": 25, "category": "Snacks", "in_stock": True, "is_popular": True},
            {"name": "Vada Pav", "local_name": "वड़ा पाव", "price_inr": 20, "category": "Snacks", "in_stock": True, "is_popular": False},
            {"name": "Poha", "local_name": "पोहा", "price_inr": 25, "category": "Breakfast", "in_stock": True, "is_popular": False},
        ]
        s3_transcript = "Cutting Chai 12 rupees, Bun Maska 25 rupees, Vada Pav 20 rupees, Poha 25 rupees"
        shop_3 = Shop(
            slug="mahalaxmi-chai-snacks",
            name="Mahalaxmi Chai & Snacks",
            category="chai_tapri",
            owner_name="Suresh Verma",
            whatsapp_number="+919880234567",
            upi_id="mahalaxmichai@okicici",
            language="hi",
            location_area="Opp. GIT Hostel Road, Udyambag, Belagavi",
            distance_km=0.1,
            latitude=15.8162,
            longitude=74.4889,
            timings="6:30 AM - 10:30 PM",
            voice_transcript=s3_transcript,
            requirements_md=build_deterministic_requirements_md(
                "Mahalaxmi Chai & Snacks", "chai_tapri", "Suresh Verma",
                "Opp. GIT Hostel Road, Udyambag, Belagavi", 15.8162, 74.4889,
                "hi", s3_transcript, "chai_tapri_menu.jpg", s3_items,
            ),
            brochure_name="chai_tapri_menu.jpg",
            photo_url="https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=800",
            radius_km_stage=2,
            posted_hours_ago=2,
            status="scaffolded",
        )
        session.add(shop_3)
        await session.flush()

        for item in s3_items:
            session.add(MenuItem(shop_id=shop_3.id, **item))

        session.add(
            Sprint(
                shop_id=shop_3.id,
                tasks_json=[
                    {"id": "t1", "title": "Verify chai & snack prices with Suresh ji", "done": False},
                    {"id": "t2", "title": "Test WhatsApp order & UPI QR flow", "done": False},
                    {"id": "t3", "title": "Print & deliver counter QR poster", "done": False},
                ],
                status="open",
            )
        )
        chat_3 = ChatThread(
            shop_id=shop_3.id,
            student_name="Rashmi Ramesh Jiddi",
            student_github="rashmijiddi",
            student_college="KLS Gogte Institute of Technology, Belagavi",
            student_distance_km=0.3,
            student_shipped_count=1,
            status="active",
            contract_status="none",
        )
        session.add(chat_3)
        await session.flush()
        session.add(
            ChatMessage(chat_id=chat_3.id, sender_role="student", content="Suresh bhaiya, I am right outside GIT hostel gate! Can build your chai pre-order QR today.")
        )

        # 4. Kaveri Stationers & Xerox [live]
        s4_items = [
            {"name": "B&W Xerox", "local_name": "ಬಿ&ಡಬ್ಲ್ಯೂ ಜೆರಾಕ್ಸ್", "price_inr": 2, "category": "Printing", "in_stock": True, "is_popular": True},
            {"name": "Color Print", "local_name": "ಕಲರ್ ಪ್ರಿಂಟ್", "price_inr": 10, "category": "Printing", "in_stock": True, "is_popular": False},
            {"name": "Spiral Binding", "local_name": "ಸ್ಪೈರಲ್ ಬೈಂಡಿಂಗ್", "price_inr": 40, "category": "Binding", "in_stock": True, "is_popular": True},
        ]
        s4_transcript = "B&W Xerox 2 rupees, Color Print 10 rupees, Spiral Binding 40 rupees"
        shop_4 = Shop(
            slug="kaveri-stationers-xerox",
            name="Kaveri Stationers & Xerox",
            category="stationery",
            owner_name="Prakash Naik",
            whatsapp_number="+919900345678",
            upi_id="kaverixerox@paytm",
            language="kn",
            location_area="Angol Main Road, Near KLS GIT, Belagavi",
            distance_km=0.4,
            latitude=15.8215,
            longitude=74.4923,
            timings="8:30 AM - 9:00 PM",
            voice_transcript=s4_transcript,
            requirements_md=build_deterministic_requirements_md(
                "Kaveri Stationers & Xerox", "stationery", "Prakash Naik",
                "Angol Main Road, Near KLS GIT, Belagavi", 15.8215, 74.4923,
                "kn", s4_transcript, "xerox_rate_list.pdf", s4_items,
            ),
            brochure_name="xerox_rate_list.pdf",
            photo_url="https://images.unsplash.com/photo-1586075010923-2dd4570fb338?w=800",
            radius_km_stage=2,
            posted_hours_ago=40,
            status="live",
        )
        session.add(shop_4)
        await session.flush()

        for item in s4_items:
            session.add(MenuItem(shop_id=shop_4.id, **item))

        session.add(
            Sprint(
                shop_id=shop_4.id,
                team_name="Campus Coders",
                student_1_name="Rohan Joshi",
                student_1_github="rohanjoshi",
                student_2_name="Divya Hegde",
                student_2_github="divyahegde",
                tasks_json=[
                    {"id": "t1", "title": "Verify print & binding rates", "done": True},
                    {"id": "t2", "title": "Test WhatsApp document print order flow", "done": True},
                    {"id": "t3", "title": "Print & deliver counter QR poster", "done": True},
                ],
                status="completed",
                badge_hash="gh-badge-kaveri-4e8b10",
                claimed_at=now - timedelta(hours=40),
                completed_at=now - timedelta(hours=8),
            )
        )
        chat_4 = ChatThread(
            shop_id=shop_4.id,
            student_name="Rohan Joshi",
            student_github="rohanjoshi",
            student_college="KLS Gogte Institute of Technology, Belagavi",
            student_distance_km=0.4,
            student_shipped_count=3,
            status="awarded",
            contract_status="signed",
            agreed_price_inr=500,
            agreed_deadline="48 hours",
            vendor_signed=True,
            student_signed=True,
            contract_md="# SkillSwap Street Micro-Contract\n\n- **Vendor:** Prakash Naik (Kaveri Stationers & Xerox)\n- **Student:** `@rohanjoshi`\n- **Stipend:** ₹500\n- **Deadline:** 48 hours",
        )
        session.add(chat_4)

        # 5-8: Additional Fresh Open Belagavi Opportunities (2km, 5km, 10km)
        extra_shops = [
            {
                "slug": "belagavi-kunda-sweets",
                "name": "Belagavi Kunda Sweets",
                "category": "bakery",
                "owner_name": "Mahesh Purohit",
                "whatsapp_number": "+919448011223",
                "upi_id": "kunda@okaxis",
                "language": "kn",
                "location_area": "Tilakwadi 1st Gate, Belagavi",
                "distance_km": 1.6,
                "latitude": 15.8392,
                "longitude": 74.5041,
                "timings": "8:00 AM - 9:30 PM",
                "voice_transcript": "Special Belagavi Kunda 240 rupees half kg, Mandige 180 rupees, Mysore Pak 160 rupees",
                "photo_url": "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=800&q=80",
                "radius_km_stage": 2,
                "posted_hours_ago": 1,
                "items": [
                    {"name": "Belagavi Kunda (500g)", "local_name": "ಬೆಳಗಾವಿ ಕುಂದಾ", "price_inr": 240, "category": "Sweets", "in_stock": True, "is_popular": True},
                    {"name": "Mandige Pack", "local_name": "ಮಾಂಡಿಗೆ", "price_inr": 180, "category": "Sweets", "in_stock": True, "is_popular": True},
                    {"name": "Mysore Pak", "local_name": "ಮೈಸೂರು ಪಾಕ್", "price_inr": 160, "category": "Sweets", "in_stock": True, "is_popular": False},
                ],
            },
            {
                "slug": "namma-filter-kaapi",
                "name": "Namma Filter Kaapi",
                "category": "chai_tapri",
                "owner_name": "Deepak Rao",
                "whatsapp_number": "+919740055667",
                "upi_id": "kaapi@okicici",
                "language": "kn",
                "location_area": "RPD College Cross, Belagavi",
                "distance_km": 3.1,
                "latitude": 15.8316,
                "longitude": 74.5067,
                "timings": "6:30 AM - 8:30 PM",
                "voice_transcript": "Degree Filter Coffee 20 rupees, Badam Milk 30 rupees, Bun Maska 25 rupees",
                "photo_url": "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80",
                "radius_km_stage": 5,
                "posted_hours_ago": 2,
                "items": [
                    {"name": "Degree Filter Coffee", "local_name": "ಫಿಲ್ಟರ್ ಕಾಫಿ", "price_inr": 20, "category": "Beverages", "in_stock": True, "is_popular": True},
                    {"name": "Hot Badam Milk", "local_name": "ಬಾದಾಮಿ ಹಾಲು", "price_inr": 30, "category": "Beverages", "in_stock": True, "is_popular": True},
                    {"name": "Bun Maska", "local_name": "ಬನ್ ಮಸ್ಕಾ", "price_inr": 25, "category": "Snacks", "in_stock": True, "is_popular": False},
                ],
            },
            {
                "slug": "bawarchi-biryani-corner",
                "name": "Bawarchi Biryani Corner",
                "category": "food_stall",
                "owner_name": "Imran Khan",
                "whatsapp_number": "+919886677889",
                "upi_id": "bawarchi@ybl",
                "language": "hi",
                "location_area": "Udyambag Industrial Gate, Belagavi",
                "distance_km": 0.9,
                "latitude": 15.8195,
                "longitude": 74.4952,
                "timings": "11:30 AM - 10:30 PM",
                "voice_transcript": "Chicken Dum Biryani 120 rupees, Egg Biryani 90 rupees, Kebab Plate 80 rupees",
                "photo_url": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80",
                "radius_km_stage": 2,
                "posted_hours_ago": 1,
                "items": [
                    {"name": "Chicken Dum Biryani", "local_name": "चिकन दम बिरयानी", "price_inr": 120, "category": "Meals", "in_stock": True, "is_popular": True},
                    {"name": "Egg Biryani", "local_name": "अंडा बिरयानी", "price_inr": 90, "category": "Meals", "in_stock": True, "is_popular": False},
                    {"name": "Kebab Plate", "local_name": "कबाब प्लेट", "price_inr": 80, "category": "Starters", "in_stock": True, "is_popular": True},
                ],
            },
            {
                "slug": "campus-cycle-repair",
                "name": "Campus Cycle & Gear Repair",
                "category": "hardware",
                "owner_name": "Santosh Pawar",
                "whatsapp_number": "+919916644332",
                "upi_id": "santoshcycle@okaxis",
                "language": "mr",
                "location_area": "Shahapur Main Road, Belagavi",
                "distance_km": 6.4,
                "latitude": 15.8470,
                "longitude": 74.5160,
                "timings": "9:00 AM - 8:00 PM",
                "voice_transcript": "Puncture repair 30 rupees, Gear tuning 120 rupees, Full cycle service 250 rupees",
                "photo_url": "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?auto=format&fit=crop&w=800&q=80",
                "radius_km_stage": 10,
                "posted_hours_ago": 4,
                "items": [
                    {"name": "Puncture Repair", "local_name": "पंक्चर दुरुस्ती", "price_inr": 30, "category": "Repair", "in_stock": True, "is_popular": True},
                    {"name": "Gear Tuning", "local_name": "गियर ट्यूनिंग", "price_inr": 120, "category": "Service", "in_stock": True, "is_popular": False},
                    {"name": "Full Cycle Service", "local_name": "फुल सायकल सर्व्हिस", "price_inr": 250, "category": "Service", "in_stock": True, "is_popular": True},
                ],
            },
        ]

        for entry in extra_shops:
            extra = Shop(
                slug=entry["slug"],
                name=entry["name"],
                category=entry["category"],
                owner_name=entry["owner_name"],
                whatsapp_number=entry["whatsapp_number"],
                upi_id=entry["upi_id"],
                language=entry["language"],
                location_area=entry["location_area"],
                distance_km=entry["distance_km"],
                latitude=entry["latitude"],
                longitude=entry["longitude"],
                timings=entry["timings"],
                voice_transcript=entry["voice_transcript"],
                requirements_md=build_deterministic_requirements_md(
                    entry["name"],
                    entry["category"],
                    entry["owner_name"],
                    entry["location_area"],
                    entry["latitude"],
                    entry["longitude"],
                    entry["language"],
                    entry["voice_transcript"],
                    "shop_board.jpg",
                    entry["items"],
                ),
                brochure_name="shop_board.jpg",
                photo_url=entry["photo_url"],
                radius_km_stage=entry["radius_km_stage"],
                posted_hours_ago=entry["posted_hours_ago"],
                status="scaffolded",
            )
            session.add(extra)
            await session.flush()
            for m in entry["items"]:
                session.add(MenuItem(shop_id=extra.id, **m))
            session.add(
                Sprint(
                    shop_id=extra.id,
                    tasks_json=[
                        {"id": "t1", "title": "Verify menu item prices with vendor", "done": False},
                        {"id": "t2", "title": "Test WhatsApp order & UPI QR flow", "done": False},
                        {"id": "t3", "title": "Print & deliver counter QR poster", "done": False},
                    ],
                    status="open",
                )
            )

        await session.commit()
