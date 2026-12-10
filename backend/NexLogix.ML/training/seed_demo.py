"""
seed_demo.py — NexLogix Manager Showcase Demo Data Reset & Seed Script

Clears existing operational tables (DeliveryExceptions, Shipments, DeliveryRoutes,
Hubs, Customers) while preserving Users so your login remains intact, uploads a clean
showcase dataset across all 4 hubs (with sanjay.adm037@gmail.com on all customers
for live Gmail Smart Link testing), and retrains risk_model.pkl.

Usage:
    cd backend/NexLogix.ML
    .venv/bin/python training/seed_demo.py
"""

import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))
load_dotenv(BASE_DIR / ".env")

from app.db import DEFAULT_DB_URL, normalize_database_url  # noqa: E402
from training.train_model import train  # noqa: E402

DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", DEFAULT_DB_URL))
DEMO_EMAIL = "sanjay.adm037@gmail.com"


def seed_demo_database():
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)
    is_mysql = engine.dialect.name == "mysql"
    q = "`" if is_mysql else '"'

    def sql(statement: str):
        return text(statement.replace('"', q))

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    print(f"── NexLogix Demo Reset ({engine.dialect.name}): Clearing operational tables ───────────")
    with engine.begin() as conn:
        # Preserve Users so current login credentials stay valid
        user_id = conn.execute(sql('SELECT "Id" FROM "Users" ORDER BY "Id" LIMIT 1')).scalar()

        if is_mysql:
            conn.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
            for table in ["DriverAssignmentChanges", "DeliveryExceptions", "Shipments", "DeliveryRoutes", "Hubs", "Customers"]:
                try:
                    conn.execute(sql(f'DELETE FROM "{table}"'))
                    conn.execute(sql(f'ALTER TABLE "{table}" AUTO_INCREMENT = 1'))
                except Exception:
                    pass
            conn.execute(text("SET FOREIGN_KEY_CHECKS = 1"))
        else:
            for table in ["DriverAssignmentChanges", "DeliveryExceptions", "Shipments", "DeliveryRoutes", "Hubs", "Customers"]:
                try:
                    conn.execute(sql(f'TRUNCATE TABLE "{table}" RESTART IDENTITY CASCADE'))
                except Exception:
                    pass

        # 1. Seed 4 Regional Hubs
        hubs_data = [
            ("North Regional Hub - Terminal 4", "TERM-4", "Portland, OR", 18),
            ("South Gateway Terminal 2", "TERM-2", "San Francisco, CA", 14),
            ("East Coast Sortation Facility - Hub A", "HUB-A", "New York, NY", 24),
            ("West Pacific Automated Logistics Depot", "WP-DEPOT", "Seattle, WA", 16),
        ]
        for name, code, loc, bays in hubs_data:
            conn.execute(
                sql(
                    'INSERT INTO "Hubs" ("Name", "Code", "Location", "TotalBays", "CreatedAt") '
                    "VALUES (:name, :code, :loc, :bays, :created)"
                ),
                {"name": name, "code": code, "loc": loc, "bays": bays, "created": now - timedelta(days=60)},
            )
        hubs = {r[1]: r[0] for r in conn.execute(sql('SELECT "Id", "Code" FROM "Hubs"')).fetchall()}

        # 2. Seed 11 Delivery Routes across the 4 Hubs
        routes_data = [
            ("R-042", "M. Vance", 28, hubs["TERM-4"], "Active"),
            ("R-018", "K. Torres", 32, hubs["TERM-4"], "Active"),
            ("R-031", "J. Sterling", 24, hubs["TERM-4"], "Active"),
            ("R-009", "L. Nguyen", 36, hubs["TERM-4"], "Active"),
            ("R-026", "R. Gomez", 22, hubs["TERM-4"], "Active"),
            ("R-204", "C. Diaz", 30, hubs["TERM-2"], "Active"),
            ("R-212", "S. Aoki", 26, hubs["TERM-2"], "Active"),
            ("R-501", "D. Rossi", 34, hubs["HUB-A"], "Active"),
            ("R-512", "T. Scott", 29, hubs["HUB-A"], "Active"),
            ("R-710", "A. Petrov", 27, hubs["WP-DEPOT"], "Active"),
            ("R-718", "W. Bradley", 31, hubs["WP-DEPOT"], "Active"),
        ]
        driver_rows = conn.execute(
            sql('SELECT "Id", LOWER("FullName") FROM "Users" WHERE "Role" = \'Driver\'')
        ).fetchall()
        driver_user_map = {r[1]: r[0] for r in driver_rows}

        for code, driver, stops, hub_id, status in routes_data:
            driver_user_id = driver_user_map.get(driver.lower())
            try:
                conn.execute(
                    sql(
                        'INSERT INTO "DeliveryRoutes" ("RouteCode", "DriverName", "DriverUserId", "TotalStops", "HubId", "Status", "CreatedAt") '
                        "VALUES (:code, :driver, :driver_user_id, :stops, :hub_id, :status, :created)"
                    ),
                    {
                        "code": code,
                        "driver": driver,
                        "driver_user_id": driver_user_id,
                        "stops": stops,
                        "hub_id": hub_id,
                        "status": status,
                        "created": now - timedelta(days=45),
                    },
                )
            except Exception:
                conn.execute(
                    sql(
                        'INSERT INTO "DeliveryRoutes" ("RouteCode", "DriverName", "TotalStops", "HubId", "Status", "CreatedAt") '
                        "VALUES (:code, :driver, :stops, :hub_id, :status, :created)"
                    ),
                    {
                        "code": code,
                        "driver": driver,
                        "stops": stops,
                        "hub_id": hub_id,
                        "status": status,
                        "created": now - timedelta(days=45),
                    },
                )
        routes = {r[1]: r[0] for r in conn.execute(sql('SELECT "Id", "RouteCode" FROM "DeliveryRoutes"')).fetchall()}

        # 3. Seed 8 Customers (all using sanjay.adm037@gmail.com for live Gmail Smart Link demo)
        customers_data = [
            ("Sarah Jenkins", DEMO_EMAIL, "+1 (503) 555-0142", "1842 Oak Street, Portland, OR 97205"),
            ("David Chen", DEMO_EMAIL, "+1 (503) 555-0189", "620 NW Everett St, Portland, OR 97209"),
            ("Elena Rostova", DEMO_EMAIL, "+1 (503) 555-0219", "915 SE Belmont St, Portland, OR 97214"),
            ("Marcus Vance", DEMO_EMAIL, "+1 (503) 555-0322", "247 NE Broadway, Portland, OR 97232"),
            ("Chloe Simmons", DEMO_EMAIL, "+1 (503) 555-0455", "1030 SW Jefferson St, Portland, OR 97201"),
            ("Brandon Lee", DEMO_EMAIL, "+1 (415) 555-0199", "742 Market St, San Francisco, CA 94102"),
            ("Sophia Patel", DEMO_EMAIL, "+1 (212) 555-0188", "350 5th Ave, New York, NY 10118"),
            ("Carlos Mendez", DEMO_EMAIL, "+1 (206) 555-0177", "1200 4th Ave, Seattle, WA 98101"),
        ]
        for name, email, phone, addr in customers_data:
            conn.execute(
                sql(
                    'INSERT INTO "Customers" ("Name", "Email", "Phone", "Address", "CreatedAt") '
                    "VALUES (:name, :email, :phone, :addr, :created)"
                ),
                {
                    "name": name,
                    "email": email,
                    "phone": phone,
                    "addr": addr,
                    "created": now - timedelta(days=30),
                },
            )
        customers = {r[1]: r[0] for r in conn.execute(sql('SELECT "Id", "Name" FROM "Customers"')).fetchall()}

        # 4. Seed 16 Curated Shipments spanning all 4 hubs, open exceptions, resolved history, and stable runs
        # Tuple format:
        # (tracking, status, sched_delta, actual_delta, origin, dest, weight, risk, pred_risk, level, cust, hub, route, created_delta)
        shipments_data = [
            # --- 5 Active Open Exception Parcels (upcoming SLA countdowns) ---
            ("NLX-084291", "Out for delivery", timedelta(minutes=24), None,
             "North Regional Hub - Terminal 4 · R-042", "1842 Oak Street, Portland, OR 97205",
             4.2, 94.0, 94.0, "Critical", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-3)),

            ("NLX-084176", "At hub · delayed", timedelta(minutes=42), None,
             "North Regional Hub - Terminal 4 · Belt B", "620 NW Everett St, Portland, OR 97209",
             2.8, 91.0, 91.0, "Critical", customers["David Chen"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-4)),

            ("NLX-083958", "Out for delivery", timedelta(minutes=68), None,
             "North Regional Hub - Terminal 4 · R-031", "915 SE Belmont St, Portland, OR 97214",
             8.7, 88.0, 88.0, "Critical", customers["Elena Rostova"], hubs["TERM-4"], routes["R-031"], timedelta(hours=-5)),

            ("NLX-091402", "Line-haul delay", timedelta(minutes=35), None,
             "South Gateway Terminal 2 · Bay 4", "742 Market St, San Francisco, CA 94102",
             6.5, 89.0, 89.0, "Critical", customers["Brandon Lee"], hubs["TERM-2"], routes["R-204"], timedelta(hours=-2)),

            ("NLX-062890", "Severe weather hold", timedelta(minutes=52), None,
             "West Pacific Automated Logistics Depot · R-710", "1200 4th Ave, Seattle, WA 98101",
             7.9, 92.0, 92.0, "Critical", customers["Carlos Mendez"], hubs["WP-DEPOT"], routes["R-710"], timedelta(hours=-2)),

            # --- Additional Hub-Stuck Parcels with realistic variation (TERM-4: 3, TERM-2: 1, HUB-A: 4, WP-DEPOT: 2) ---
            ("NLX-084488", "Sorting backlog", timedelta(minutes=50), None,
             "North Regional Hub - Terminal 4 · Belt B", "1410 SW Morrison St, Portland, OR 97205",
             5.1, 86.0, 86.0, "Critical", customers["Marcus Vance"], hubs["TERM-4"], routes["R-009"], timedelta(hours=-3)),

            ("NLX-084522", "Line-haul delay", timedelta(minutes=62), None,
             "North Regional Hub - Terminal 4 · Inbound 2", "1920 NW Couch St, Portland, OR 97209",
             6.3, 82.0, 82.0, "Moderate", customers["Chloe Simmons"], hubs["TERM-4"], routes["R-026"], timedelta(hours=-2)),

            ("NLX-073190", "At hub · delayed", timedelta(minutes=45), None,
             "East Coast Sortation Facility - Hub A · Belt B", "210 Park Ave, New York, NY 10169",
             6.8, 89.0, 89.0, "Critical", customers["Sophia Patel"], hubs["HUB-A"], routes["R-512"], timedelta(hours=-4)),

            ("NLX-073215", "Conveyor jam delay", timedelta(minutes=70), None,
             "East Coast Sortation Facility - Hub A · Inbound 2", "75 Wall St, New York, NY 10005",
             3.7, 81.0, 81.0, "Moderate", customers["Sophia Patel"], hubs["HUB-A"], routes["R-501"], timedelta(hours=-3)),

            ("NLX-073240", "Severe weather hold", timedelta(minutes=38), None,
             "East Coast Sortation Facility - Hub A · Bay 8", "30 Rockefeller Plaza, New York, NY 10112",
             9.4, 93.0, 93.0, "Critical", customers["Sophia Patel"], hubs["HUB-A"], routes["R-501"], timedelta(hours=-4)),

            ("NLX-073268", "Sorting backlog", timedelta(minutes=80), None,
             "East Coast Sortation Facility - Hub A · Belt B", "11 Madison Ave, New York, NY 10010",
             4.9, 78.0, 78.0, "Moderate", customers["Sophia Patel"], hubs["HUB-A"], routes["R-512"], timedelta(hours=-2)),

            ("NLX-062912", "Conveyor jam delay", timedelta(minutes=58), None,
             "West Pacific Automated Logistics Depot · Belt C", "901 5th Ave, Seattle, WA 98164",
             5.6, 85.0, 85.0, "Critical", customers["Carlos Mendez"], hubs["WP-DEPOT"], routes["R-718"], timedelta(hours=-3)),

            # --- 1 Escalated Exception Parcel (Hub A) ---
            ("NLX-073104", "Reassigned", timedelta(hours=2, minutes=15), None,
             "East Coast Sortation Facility - Hub A · R-501", "350 5th Ave, New York, NY 10118",
             11.4, 84.0, 84.0, "Critical", customers["Sophia Patel"], hubs["HUB-A"], routes["R-501"], timedelta(hours=-6)),

            # --- 6 Resolved Historical Parcels across the last 4 weeks (populates Analytics & ROI) ---
            ("NLX-084305", "Delivered", timedelta(days=-2), timedelta(days=-2, minutes=-15),
             "North Regional Hub - Terminal 4 · R-009", "247 NE Broadway, Portland, OR 97232",
             3.4, 18.0, 92.5, "Stable", customers["Marcus Vance"], hubs["TERM-4"], routes["R-009"], timedelta(days=-3)),

            ("NLX-084012", "Delivered", timedelta(days=-5), timedelta(days=-5, minutes=-20),
             "North Regional Hub - Terminal 4 · R-026", "1030 SW Jefferson St, Portland, OR 97201",
             5.2, 18.0, 89.0, "Stable", customers["Chloe Simmons"], hubs["TERM-4"], routes["R-026"], timedelta(days=-6)),

            ("NLX-091518", "Delivered", timedelta(days=-10), timedelta(days=-10, minutes=-10),
             "South Gateway Terminal 2 · R-204", "1055 Mission St, San Francisco, CA 94103",
             4.6, 18.0, 91.0, "Stable", customers["Brandon Lee"], hubs["TERM-2"], routes["R-204"], timedelta(days=-11)),

            ("NLX-073289", "Delivered", timedelta(days=-15), timedelta(days=-15, minutes=-25),
             "East Coast Sortation Facility - Hub A · R-512", "158 W 23rd St, New York, NY 10011",
             9.2, 18.0, 95.0, "Stable", customers["Sophia Patel"], hubs["HUB-A"], routes["R-512"], timedelta(days=-16)),

            ("NLX-062944", "Delivered", timedelta(days=-20), timedelta(days=-20, minutes=-12),
             "West Pacific Automated Logistics Depot · R-710", "2101 7th Ave, Seattle, WA 98121",
             6.1, 18.0, 87.5, "Stable", customers["Carlos Mendez"], hubs["WP-DEPOT"], routes["R-710"], timedelta(days=-21)),

            ("NLX-073412", "Delivered", timedelta(days=-25), timedelta(days=-25, minutes=-18),
             "East Coast Sortation Facility - Hub A · R-501", "88 Pine St, New York, NY 10005",
             3.9, 18.0, 90.0, "Stable", customers["Sophia Patel"], hubs["HUB-A"], routes["R-501"], timedelta(days=-26)),

            # --- 4 Active Moderate/Stable On-Time Parcels across hubs ---
            ("NLX-084410", "In Transit", timedelta(hours=3, minutes=30), None,
             "North Regional Hub - Terminal 4 · R-042", "510 SW 5th Ave, Portland, OR 97204",
             1.9, 58.0, 58.0, "Moderate", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-1)),

            ("NLX-091629", "Out for delivery", timedelta(hours=4), None,
             "South Gateway Terminal 2 · R-212", "480 Castro St, San Francisco, CA 94114",
             1.8, 32.0, 32.0, "Stable", customers["Brandon Lee"], hubs["TERM-2"], routes["R-212"], timedelta(hours=-3)),

            ("NLX-073550", "Dispatched", timedelta(hours=5), None,
             "East Coast Sortation Facility - Hub A · R-512", "450 Lexington Ave, New York, NY 10017",
             2.5, 24.0, 24.0, "Stable", customers["Sophia Patel"], hubs["HUB-A"], routes["R-512"], timedelta(hours=-4)),

            ("NLX-063011", "In Transit", timedelta(hours=4, minutes=45), None,
             "West Pacific Automated Logistics Depot · R-718", "400 Broad St, Seattle, WA 98109",
             3.1, 28.0, 28.0, "Stable", customers["Carlos Mendez"], hubs["WP-DEPOT"], routes["R-718"], timedelta(hours=-5)),

            # --- Full Corridor Stops for Driver Console & Route Simulator (R-042, R-018, R-031, R-009) ---
            ("NLX-084601", "Out for delivery", timedelta(minutes=18), None,
             "North Regional Hub - Terminal 4 · R-042", "420 NW 11th Ave, Portland, OR 97209",
             2.6, 22.0, 22.0, "Stable", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-2)),
            ("NLX-084602", "In Transit", timedelta(minutes=30), None,
             "North Regional Hub - Terminal 4 · R-042", "1205 NW Glisan St, Portland, OR 97209",
             3.1, 34.0, 34.0, "Stable", customers["Elena Rostova"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-2)),
            ("NLX-084603", "Delivered", timedelta(minutes=-35), timedelta(minutes=-38),
             "North Regional Hub - Terminal 4 · R-042", "818 NW Flanders St, Portland, OR 97209",
             1.9, 12.0, 25.0, "Stable", customers["Chloe Simmons"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-4)),
            ("NLX-084611", "Out for delivery", timedelta(minutes=44), None,
             "North Regional Hub - Terminal 4 · R-042", "2214 NW Everett St, Portland, OR 97210",
             3.3, 31.0, 31.0, "Stable", customers["David Chen"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-2)),
            ("NLX-084612", "Out for delivery", timedelta(minutes=56), None,
             "North Regional Hub - Terminal 4 · R-042", "1604 SW Alder St, Portland, OR 97205",
             2.4, 27.0, 27.0, "Stable", customers["Marcus Vance"], hubs["TERM-4"], routes["R-042"], timedelta(hours=-2)),

            ("NLX-084621", "Out for delivery", timedelta(minutes=12), None,
             "North Regional Hub - Terminal 4 · R-018", "3100 NW Front Ave, Portland, OR 97210",
             5.2, 24.0, 24.0, "Stable", customers["David Chen"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084622", "Out for delivery", timedelta(minutes=22), None,
             "North Regional Hub - Terminal 4 · R-018", "2410 NW 26th Ave, Portland, OR 97210",
             3.7, 29.0, 29.0, "Stable", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084604", "Out for delivery", timedelta(minutes=30), None,
             "North Regional Hub - Terminal 4 · R-018", "2214 NW Nicolai St, Portland, OR 97210",
             4.4, 54.0, 54.0, "Moderate", customers["David Chen"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084623", "Out for delivery", timedelta(minutes=38), None,
             "North Regional Hub - Terminal 4 · R-018", "1850 NW Nicolai St, Portland, OR 97209",
             2.9, 33.0, 33.0, "Stable", customers["Elena Rostova"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084624", "In Transit", timedelta(minutes=56), None,
             "North Regional Hub - Terminal 4 · R-018", "1420 NW 17th Ave, Portland, OR 97209",
             3.1, 28.0, 28.0, "Stable", customers["Marcus Vance"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084625", "In Transit", timedelta(minutes=68), None,
             "North Regional Hub - Terminal 4 · R-018", "890 NW 13th Ave, Portland, OR 97209",
             1.6, 21.0, 21.0, "Stable", customers["Chloe Simmons"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084626", "In Transit", timedelta(minutes=82), None,
             "North Regional Hub - Terminal 4 · R-018", "450 NW 9th Ave, Portland, OR 97209",
             2.3, 18.0, 18.0, "Stable", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),
            ("NLX-084627", "In Transit", timedelta(minutes=96), None,
             "North Regional Hub - Terminal 4 · R-018", "120 NW Broadway, Portland, OR 97209",
             4.8, 36.0, 36.0, "Stable", customers["David Chen"], hubs["TERM-4"], routes["R-018"], timedelta(hours=-3)),

            ("NLX-084631", "Out for delivery", timedelta(minutes=20), None,
             "North Regional Hub - Terminal 4 · R-031", "110 SE Water Ave, Portland, OR 97214",
             6.1, 25.0, 25.0, "Stable", customers["Elena Rostova"], hubs["TERM-4"], routes["R-031"], timedelta(hours=-3)),
            ("NLX-084632", "Out for delivery", timedelta(minutes=34), None,
             "North Regional Hub - Terminal 4 · R-031", "425 SE MLK Jr Blvd, Portland, OR 97214",
             3.2, 29.0, 29.0, "Stable", customers["Marcus Vance"], hubs["TERM-4"], routes["R-031"], timedelta(hours=-3)),
            ("NLX-084633", "In Transit", timedelta(minutes=48), None,
             "North Regional Hub - Terminal 4 · R-031", "720 SE Grand Ave, Portland, OR 97214",
             2.5, 22.0, 22.0, "Stable", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-031"], timedelta(hours=-3)),
            ("NLX-084634", "In Transit", timedelta(minutes=86), None,
             "North Regional Hub - Terminal 4 · R-031", "1402 SE Morrison St, Portland, OR 97214",
             4.0, 31.0, 31.0, "Stable", customers["Chloe Simmons"], hubs["TERM-4"], routes["R-031"], timedelta(hours=-3)),
            ("NLX-084635", "In Transit", timedelta(minutes=98), None,
             "North Regional Hub - Terminal 4 · R-031", "1820 SE Hawthorne Blvd, Portland, OR 97214",
             2.8, 19.0, 19.0, "Stable", customers["David Chen"], hubs["TERM-4"], routes["R-031"], timedelta(hours=-3)),

            ("NLX-084641", "Out for delivery", timedelta(minutes=16), None,
             "North Regional Hub - Terminal 4 · R-009", "800 NE Oregon St, Portland, OR 97232",
             2.9, 21.0, 21.0, "Stable", customers["Marcus Vance"], hubs["TERM-4"], routes["R-009"], timedelta(hours=-3)),
            ("NLX-084642", "Out for delivery", timedelta(minutes=28), None,
             "North Regional Hub - Terminal 4 · R-009", "1220 NE Multnomah St, Portland, OR 97232",
             3.4, 26.0, 26.0, "Stable", customers["Chloe Simmons"], hubs["TERM-4"], routes["R-009"], timedelta(hours=-3)),
            ("NLX-084643", "Out for delivery", timedelta(minutes=40), None,
             "North Regional Hub - Terminal 4 · R-009", "1605 NE Weidler St, Portland, OR 97232",
             1.9, 30.0, 30.0, "Stable", customers["Sarah Jenkins"], hubs["TERM-4"], routes["R-009"], timedelta(hours=-3)),
            ("NLX-084644", "In Transit", timedelta(minutes=75), None,
             "North Regional Hub - Terminal 4 · R-009", "2910 NE Sandy Blvd, Portland, OR 97232",
             4.2, 33.0, 33.0, "Stable", customers["David Chen"], hubs["TERM-4"], routes["R-009"], timedelta(hours=-3)),
            ("NLX-084645", "In Transit", timedelta(minutes=90), None,
             "North Regional Hub - Terminal 4 · R-009", "3405 NE Fremont St, Portland, OR 97212",
             2.7, 22.0, 22.0, "Stable", customers["Elena Rostova"], hubs["TERM-4"], routes["R-009"], timedelta(hours=-3)),
        ]

        for (
            tracking, status, sched_delta, actual_delta, origin, dest,
            weight, risk, pred_risk, level, cust_id, hub_id, route_id, created_delta
        ) in shipments_data:
            conn.execute(
                sql(
                    'INSERT INTO "Shipments" '
                    '("TrackingNumber", "Status", "ScheduledDelivery", "ActualDelivery", "OriginAddress", "DestinationAddress", '
                    '"WeightKg", "RiskScore", "PredictedRiskScore", "RiskLevel", "CustomerId", "AssignedUserId", "HubId", "RouteId", "CreatedAt") '
                    "VALUES (:tracking, :status, :sched, :actual, :origin, :dest, "
                    ":weight, :risk, :pred_risk, :level, :cust_id, :user_id, :hub_id, :route_id, :created)"
                ),
                {
                    "tracking": tracking,
                    "status": status,
                    "sched": now + sched_delta,
                    "actual": (now + actual_delta) if actual_delta is not None else None,
                    "origin": origin,
                    "dest": dest,
                    "weight": weight,
                    "risk": risk,
                    "pred_risk": pred_risk,
                    "level": level,
                    "cust_id": cust_id,
                    "user_id": user_id,
                    "hub_id": hub_id,
                    "route_id": route_id,
                    "created": now + created_delta,
                },
            )
        shipments = {r[1]: r[0] for r in conn.execute(sql('SELECT "Id", "TrackingNumber" FROM "Shipments"')).fetchall()}

        # 5. Seed 12 Distinct DeliveryExceptions (strictly 1 per shipment, spanning Open / Resolved / Escalated)
        exceptions_data = [
            # 5 Open (Unresolved)
            (shipments["NLX-084291"], "Gate Lock",
             "Consignee profile lacks apartment security gate keypad PIN. Driver unable to access lobby.",
             "Open", now - timedelta(minutes=18), None),

            (shipments["NLX-084176"], "Hub Delay",
             "Inbound feeder truck arrived 38m behind schedule. Package missed Belt B primary sort wave.",
             "Open", now - timedelta(minutes=34), None),

            (shipments["NLX-083958"], "Customer Away",
             "Direct signature required by shipper. Telemetry indicates recipient returns home after 17:30.",
             "Open", now - timedelta(minutes=12), None),

            (shipments["NLX-091402"], "Line-haul Stoppage",
             "Interstate arterial congestion halted feeder transit into South Gateway Terminal 2.",
             "Open", now - timedelta(minutes=27), None),

            (shipments["NLX-062890"], "Severe Weather",
             "Coastal rainstorm slowing arterial transit along West Pacific Depot corridor.",
             "Open", now - timedelta(minutes=41), None),

            # 1 Escalated
            (shipments["NLX-073104"], "Address Anomaly",
             "Commercial suite number missing from manifest. Escalated to Hub A dispatcher desk.",
             "Escalated", now - timedelta(hours=3), None),

            # 6 Resolved across past 4 weeks (populates Analytics & ROI Breakdown + 4-week chart)
            (shipments["NLX-084305"], "Gate Lock",
             "Security keypad missing | [Resolved via Smart Locker Redirect]: Redirected to Central Station 24/7 Locker.",
             "Resolved", now - timedelta(days=2), now - timedelta(days=2) + timedelta(minutes=14)),

            (shipments["NLX-084012"], "Customer Away",
             "Signature required | [Resolved via Customer Self-Service Link]: Authorized digital safe-drop waiver.",
             "Resolved", now - timedelta(days=5), now - timedelta(days=5) + timedelta(minutes=19)),

            (shipments["NLX-091518"], "Hub Delay",
             "Belt backlog | [Resolved via Dynamic Time-Window Shift]: Evening window confirmed by consignee.",
             "Resolved", now - timedelta(days=10), now - timedelta(days=10) + timedelta(minutes=22)),

            (shipments["NLX-073289"], "Severe Weather",
             "Snow corridor hold | [Resolved via Smart Locker Redirect]: Held at Metro Hub 24/7 Locker #312.",
             "Resolved", now - timedelta(days=15), now - timedelta(days=15) + timedelta(minutes=30)),

            (shipments["NLX-062944"], "Address Anomaly",
             "Missing unit # | [Resolved via Customer Self-Service Link]: Customer confirmed Unit 408 entry instructions.",
             "Resolved", now - timedelta(days=20), now - timedelta(days=20) + timedelta(minutes=11)),

            (shipments["NLX-073412"], "Hub Delay",
             "Feeder arrival lag | [Resolved via Dynamic Time-Window Shift]: Shifted +1h commercial drop.",
             "Resolved", now - timedelta(days=25), now - timedelta(days=25) + timedelta(minutes=18)),
        ]

        for ship_id, ex_type, desc, status, reported_at, resolved_at in exceptions_data:
            conn.execute(
                sql(
                    'INSERT INTO "DeliveryExceptions" '
                    '("ShipmentId", "ExceptionType", "Description", "Status", "ReportedAt", "ResolvedAt") '
                    "VALUES (:ship_id, :ex_type, :desc, :status, :reported, :resolved)"
                ),
                {
                    "ship_id": ship_id,
                    "ex_type": ex_type,
                    "desc": desc,
                    "status": status,
                    "reported": reported_at,
                    "resolved": resolved_at,
                },
            )

        # 6. Seed Driver Assignment Changes (if DriverAssignmentChanges table exists)
        try:
            changes_data = [
                ("PreAlertShift", "Delivery Window Shifted +45m — NLX-084291",
                 "Inbound feeder truck delayed at Sortation Bay 7. Stop delivery window shifted +45m.",
                 "Bay 7 · Original 10:39 window", "Standby Bay · Shifted +45m",
                 "Critical", "Hub Telematics", False, None, now - timedelta(minutes=14),
                 driver_user_map.get("m. vance"), routes["R-042"], shipments["NLX-084291"]),
                ("SmartLinkUpdate", "Customer Gate Access PIN Added — NLX-084602",
                 "Consignee submitted Smart Link entry instructions: Gate/Access Code #4829.",
                 "No gate code on manifest", "Gate/Access Code: #4829",
                 "High", "Customer Smart Link", False, None, now - timedelta(minutes=6),
                 driver_user_map.get("m. vance"), routes["R-042"], shipments["NLX-084602"]),
                ("SmartLinkSent", "Gate Lock Alert — NLX-084176",
                 "Smart Link ready for 620 NW Everett St. Watch for incoming Gate PIN or Locker redirect.",
                 "620 NW Everett St (Locked Gate)", "Awaiting Smart Link confirmation",
                 "Critical", "Exception Queue", False, None, now - timedelta(minutes=9),
                 driver_user_map.get("k. torres"), routes["R-018"], shipments["NLX-084176"]),
                ("BayReassign", "Staged at Standby Bay — NLX-083958",
                 "Load moved from congested sortation lane to Standby Bay on Route R-031.",
                 "Sortation Lane B", "Standby Bay · R-031",
                 "High", "Hub Telematics", False, None, now - timedelta(minutes=18),
                 driver_user_map.get("j. sterling"), routes["R-031"], shipments["NLX-083958"]),
            ]
            for c_type, title, summary, prev_v, new_v, sev, src, ack, ack_at, created_at, drv_id, r_id, s_id in changes_data:
                conn.execute(
                    sql(
                        'INSERT INTO "DriverAssignmentChanges" '
                        '("ChangeType", "Title", "Summary", "PreviousValue", "NewValue", "Severity", "Source", '
                        '"IsAcknowledged", "AcknowledgedAt", "CreatedAt", "DriverUserId", "RouteId", "ShipmentId") '
                        "VALUES (:ct, :title, :summary, :pv, :nv, :sev, :src, :ack, :ack_at, :created, :drv, :rid, :sid)"
                    ),
                    {
                        "ct": c_type, "title": title, "summary": summary, "pv": prev_v, "nv": new_v,
                        "sev": sev, "src": src, "ack": ack, "ack_at": ack_at, "created": created_at,
                        "drv": drv_id, "rid": r_id, "sid": s_id,
                    },
                )
        except Exception:
            pass

        counts = {
            tbl: conn.execute(sql(f'SELECT COUNT(*) FROM "{tbl}"')).scalar()
            for tbl in ["Users", "Hubs", "DeliveryRoutes", "Customers", "Shipments", "DeliveryExceptions"]
        }

    print(f"✓ Seeded {engine.dialect.name} demo database: {counts}")
    print("\n── Retraining ML model on fresh demo data ─────────────────────")
    metrics = train()
    print(f"✓ Demo reset & ML sync complete! Accuracy: {metrics['accuracy']}%")


if __name__ == "__main__":
    seed_demo_database()
