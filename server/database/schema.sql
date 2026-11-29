-- MandiLens SQLite Schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    display_name TEXT NOT NULL,
    phone TEXT UNIQUE,
    village TEXT,
    district TEXT,
    state TEXT DEFAULT 'Maharashtra',
    preferred_language TEXT DEFAULT 'en',
    role TEXT DEFAULT 'FARMER',
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS passkey_credentials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    credential_id TEXT UNIQUE NOT NULL,
    public_key TEXT NOT NULL,
    counter INTEGER DEFAULT 0,
    transports TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS auth_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge TEXT NOT NULL,
    user_id INTEGER,
    type TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    user_id INTEGER NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS villages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    district TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS crops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    name_hi TEXT,
    name_mr TEXT,
    category TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mandis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    village TEXT,
    district TEXT,
    state TEXT DEFAULT 'Maharashtra',
    latitude REAL,
    longitude REAL,
    market_type TEXT DEFAULT 'APMC',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS market_prices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mandi_id INTEGER,
    crop_id INTEGER NOT NULL,
    grade TEXT,
    min_price REAL,
    max_price REAL,
    modal_price REAL NOT NULL,
    source TEXT NOT NULL,
    is_simulated INTEGER DEFAULT 1,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (mandi_id) REFERENCES mandis(id) ON DELETE CASCADE,
    FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS direct_buyers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    village TEXT,
    district TEXT,
    latitude REAL,
    longitude REAL,
    is_verified INTEGER DEFAULT 0,
    adat_fee_pct REAL DEFAULT 0,
    payment_terms TEXT DEFAULT 'Within 48 hours',
    active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS direct_buyer_prices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL,
    crop_id INTEGER NOT NULL,
    grade TEXT NOT NULL,
    offered_price REAL NOT NULL,
    pickup_included INTEGER DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'Illustrative Demo Buyer Quote',
    is_simulated INTEGER DEFAULT 1,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES direct_buyers(id) ON DELETE CASCADE,
    FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS farmer_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    creator_id INTEGER NOT NULL,
    village TEXT NOT NULL,
    crop_id INTEGER NOT NULL,
    target_quantity REAL NOT NULL,
    total_quantity REAL DEFAULT 0,
    min_grade TEXT DEFAULT 'Grade B',
    description TEXT,
    allow_overbooking INTEGER DEFAULT 0,
    status TEXT DEFAULT 'OPEN',
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creator_id) REFERENCES users(id),
    FOREIGN KEY (crop_id) REFERENCES crops(id)
);

CREATE TABLE IF NOT EXISTS group_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    pledged_quantity REAL NOT NULL,
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(group_id, user_id),
    FOREIGN KEY (group_id) REFERENCES farmer_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER,
    farmer_id INTEGER,
    warehouse_receipt_id INTEGER,
    crop_id INTEGER NOT NULL,
    grade TEXT,
    quantity REAL NOT NULL,
    village TEXT,
    reference_price REAL,
    status TEXT DEFAULT 'OPEN',
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (group_id) REFERENCES farmer_groups(id),
    FOREIGN KEY (farmer_id) REFERENCES users(id),
    FOREIGN KEY (crop_id) REFERENCES crops(id)
);

CREATE TABLE IF NOT EXISTS bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lot_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    price_per_quintal REAL NOT NULL,
    pickup_included INTEGER DEFAULT 0,
    payment_timeline TEXT,
    status TEXT DEFAULT 'PENDING',
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE CASCADE,
    FOREIGN KEY (buyer_id) REFERENCES direct_buyers(id)
);

CREATE TABLE IF NOT EXISTS counter_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bid_id INTEGER NOT NULL,
    farmer_id INTEGER NOT NULL,
    proposed_price REAL NOT NULL,
    note TEXT,
    status TEXT DEFAULT 'PENDING',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (bid_id) REFERENCES bids(id) ON DELETE CASCADE,
    FOREIGN KEY (farmer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_reference TEXT UNIQUE NOT NULL,
    lot_id INTEGER NOT NULL,
    accepted_bid_id INTEGER NOT NULL,
    farmer_id INTEGER,
    buyer_id INTEGER NOT NULL,
    crop_id INTEGER NOT NULL,
    agreed_price REAL NOT NULL,
    quantity REAL NOT NULL,
    total_amount REAL NOT NULL,
    status TEXT DEFAULT 'LOT_PLEDGED',
    payment_status TEXT DEFAULT 'PENDING',
    expected_pickup_date DATE,
    dispatched_at DATETIME,
    payment_confirmed_at DATETIME,
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lot_id) REFERENCES lots(id),
    FOREIGN KEY (accepted_bid_id) REFERENCES bids(id),
    FOREIGN KEY (farmer_id) REFERENCES users(id),
    FOREIGN KEY (buyer_id) REFERENCES direct_buyers(id),
    FOREIGN KEY (crop_id) REFERENCES crops(id)
);

CREATE TABLE IF NOT EXISTS order_stages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    stage TEXT NOT NULL,
    completed_at DATETIME,
    details TEXT,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS weighing_slips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL UNIQUE,
    initial_quantity REAL,
    actual_quantity REAL,
    grade TEXT,
    final_amount REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    reminder_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    crop_id INTEGER,
    mandi_id INTEGER,
    target_price REAL,
    condition TEXT,
    trigger_at DATETIME,
    status TEXT DEFAULT 'ACTIVE',
    sms_enabled INTEGER DEFAULT 0,
    whatsapp_enabled INTEGER DEFAULT 0,
    voice_enabled INTEGER DEFAULT 0,
    triggered_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (crop_id) REFERENCES crops(id),
    FOREIGN KEY (mandi_id) REFERENCES mandis(id)
);

CREATE TABLE IF NOT EXISTS notification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reminder_id INTEGER,
    user_id INTEGER NOT NULL,
    channel TEXT NOT NULL,
    message TEXT NOT NULL,
    is_simulated INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (reminder_id) REFERENCES reminders(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS warehouses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    village TEXT,
    district TEXT,
    state TEXT DEFAULT 'Maharashtra',
    latitude REAL,
    longitude REAL,
    registration_status TEXT DEFAULT 'PENDING_VERIFICATION',
    registration_number TEXT,
    storage_type TEXT,
    capacity REAL,
    available_capacity REAL,
    monthly_cost_per_quintal REAL,
    supported_crops TEXT,
    contact_phone TEXT,
    active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS warehouse_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_id TEXT UNIQUE NOT NULL,
    farmer_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    crop_id INTEGER NOT NULL,
    grade TEXT,
    quantity REAL NOT NULL,
    moisture_status TEXT,
    quality_status TEXT,
    storage_start_date DATE,
    valid_until DATE,
    storage_cost_per_quintal REAL,
    status TEXT DEFAULT 'BOOKED',
    listed_quantity REAL DEFAULT 0,
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (crop_id) REFERENCES crops(id)
);

CREATE TABLE IF NOT EXISTS loan_enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_id INTEGER NOT NULL,
    farmer_id INTEGER NOT NULL,
    estimated_crop_value REAL NOT NULL,
    estimated_ltv REAL DEFAULT 70,
    estimated_loan_amount REAL NOT NULL,
    status TEXT DEFAULT 'INFORMATION_REQUESTED',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (receipt_id) REFERENCES warehouse_receipts(id) ON DELETE CASCADE,
    FOREIGN KEY (farmer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS market_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL UNIQUE,
    solo_benchmark_price REAL,
    actual_net_price REAL,
    pledged_quantity REAL,
    matched_quantity REAL,
    spoilage_deadline DATETIME,
    is_demo INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    action TEXT NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for frequent queries
CREATE INDEX IF NOT EXISTS idx_market_prices_crop ON market_prices(crop_id);
CREATE INDEX IF NOT EXISTS idx_market_prices_mandi ON market_prices(mandi_id);
CREATE INDEX IF NOT EXISTS idx_groups_crop ON farmer_groups(crop_id);
CREATE INDEX IF NOT EXISTS idx_groups_status ON farmer_groups(status);
CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_lots_crop ON lots(crop_id);
CREATE INDEX IF NOT EXISTS idx_lots_status ON lots(status);
CREATE INDEX IF NOT EXISTS idx_lots_farmer ON lots(farmer_id);
CREATE INDEX IF NOT EXISTS idx_bids_lot ON bids(lot_id);
CREATE INDEX IF NOT EXISTS idx_bids_status ON bids(status);
CREATE INDEX IF NOT EXISTS idx_orders_farmer ON orders(farmer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id);
CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);
CREATE INDEX IF NOT EXISTS idx_receipts_farmer ON warehouse_receipts(farmer_id);
CREATE INDEX IF NOT EXISTS idx_receipts_status ON warehouse_receipts(status);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);
