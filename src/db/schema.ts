import { pgTable, varchar, text, integer, numeric, timestamp, date, boolean } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 120 }).notNull().unique(),
  role: varchar("role", { length: 30 }).notNull().default("viewer"),
  phone: varchar("phone", { length: 30 }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const investors = pgTable("investors", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 120 }),
  phone: varchar("phone", { length: 30 }),
  nationalId: varchar("national_id", { length: 50 }),
  bankName: varchar("bank_name", { length: 100 }),
  bankAccount: varchar("bank_account", { length: 50 }),
  mpesaNumber: varchar("mpesa_number", { length: 30 }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const vehicles = pgTable("vehicles", {
  id: varchar("id", { length: 36 }).primaryKey(),
  plate: varchar("plate", { length: 20 }).notNull().unique(),
  make: varchar("make", { length: 50 }).notNull(),
  model: varchar("model", { length: 50 }).notNull(),
  year: integer("year"),
  color: varchar("color", { length: 30 }),
  investorId: varchar("investor_id", { length: 36 }).references(() => investors.id),
  dailyRate: numeric("daily_rate").notNull().default("3000"),
  status: varchar("status", { length: 30 }).notNull().default("available"), // available, on_hire, maintenance
  insuranceExpiry: date("insurance_expiry"),
  inspectionExpiry: date("inspection_expiry"),
  speedGovernorExpiry: date("speed_governor_expiry"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const drivers = pgTable("drivers", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  phone: varchar("phone", { length: 30 }).notNull(),
  licenseNumber: varchar("license_number", { length: 50 }).notNull(),
  licenseExpiry: date("license_expiry"),
  nationalId: varchar("national_id", { length: 50 }),
  status: varchar("status", { length: 30 }).notNull().default("active"), // active, suspended, inactive
  rating: numeric("rating").default("5.0"),
  assignedVehicleId: varchar("assigned_vehicle_id", { length: 36 }).references(() => vehicles.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const hires = pgTable("hires", {
  id: varchar("id", { length: 36 }).primaryKey(),
  vehicleId: varchar("vehicle_id", { length: 36 }).references(() => vehicles.id),
  driverId: varchar("driver_id", { length: 36 }).references(() => drivers.id),
  hireDate: date("hire_date").notNull(),
  returnDate: date("return_date"),
  days: integer("days").notNull().default(1),
  dailyRate: numeric("daily_rate").notNull(),
  totalAmount: numeric("total_amount").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("active"), // active, completed, returned
  paymentStatus: varchar("payment_status", { length: 20 }).notNull().default("pending"), // pending, paid, partial
  paymentReference: varchar("payment_reference", { length: 100 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const trips = pgTable("trips", {
  id: varchar("id", { length: 36 }).primaryKey(),
  hireId: varchar("hire_id", { length: 36 }).references(() => hires.id),
  vehicleId: varchar("vehicle_id", { length: 36 }).references(() => vehicles.id),
  driverId: varchar("driver_id", { length: 36 }).references(() => drivers.id),
  startLocation: varchar("start_location", { length: 150 }),
  endLocation: varchar("end_location", { length: 150 }),
  startOdometer: integer("start_odometer"),
  endOdometer: integer("end_odometer"),
  status: varchar("status", { length: 30 }).default("in_progress"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const expenses = pgTable("expenses", {
  id: varchar("id", { length: 36 }).primaryKey(),
  category: varchar("category", { length: 50 }).notNull(),
  description: text("description").notNull(),
  amount: numeric("amount").notNull(),
  date: date("date").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, approved, rejected
  approvedBy: varchar("approved_by", { length: 36 }).references(() => users.id),
  receiptUrl: text("receipt_url"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const vehicleExpenses = pgTable("vehicle_expenses", {
  id: varchar("id", { length: 36 }).primaryKey(),
  vehicleId: varchar("vehicle_id", { length: 36 }).references(() => vehicles.id).notNull(),
  category: varchar("category", { length: 50 }).notNull(), // Fuel, Repair, Wash, Tolls, Insurance
  description: text("description").notNull(),
  amount: numeric("amount").notNull(),
  date: date("date").notNull(),
  paidBy: varchar("paid_by", { length: 30 }).default("company"), // company, investor, driver
  receiptUrl: text("receipt_url"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const maintenance = pgTable("maintenance", {
  id: varchar("id", { length: 36 }).primaryKey(),
  vehicleId: varchar("vehicle_id", { length: 36 }).references(() => vehicles.id).notNull(),
  serviceType: varchar("service_type", { length: 100 }).notNull(),
  cost: numeric("cost").notNull(),
  serviceDate: date("service_date").notNull(),
  nextServiceDate: date("next_service_date"),
  odometer: integer("odometer"),
  garage: varchar("garage", { length: 120 }),
  status: varchar("status", { length: 30 }).notNull().default("completed"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const ledgerEntries = pgTable("ledger_entries", {
  id: varchar("id", { length: 36 }).primaryKey(),
  date: date("date").notNull(),
  accountType: varchar("account_type", { length: 30 }).notNull(), // company, investor
  investorId: varchar("investor_id", { length: 36 }).references(() => investors.id),
  entryType: varchar("entry_type", { length: 20 }).notNull(), // credit, debit
  amount: numeric("amount").notNull(),
  description: text("description").notNull(),
  reference: varchar("reference", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }),
  userName: varchar("user_name", { length: 100 }),
  action: varchar("action", { length: 50 }).notNull(),
  entityType: varchar("entity_type", { length: 50 }).notNull(),
  entityId: varchar("entity_id", { length: 50 }),
  details: text("details"),
  ipAddress: varchar("ip_address", { length: 45 }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const settings = pgTable("settings", {
  key: varchar("key", { length: 50 }).primaryKey(),
  value: text("value").notNull(),
  description: text("description"),
  updatedAt: timestamp("updated_at").defaultNow(),
});