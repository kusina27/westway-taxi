import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { pool } from "@/db";

export const dynamic = "force-dynamic";

const CAR_IMAGES = [
  "https://images.pexels.com/photos/35417660/pexels-photo-35417660.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/10638649/pexels-photo-10638649.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/36989263/pexels-photo-36989263.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/33323574/pexels-photo-33323574.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/11877375/pexels-photo-11877375.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/37675872/pexels-photo-37675872.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/31574925/pexels-photo-31574925.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/31574911/pexels-photo-31574911.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/31574907/pexels-photo-31574907.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  "https://images.pexels.com/photos/31574924/pexels-photo-31574924.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
];

export async function POST() {
  try {
    const count = await pool.query(`SELECT COUNT(*)::int as c FROM users`);
    if (Number(count.rows[0]?.c || 0) > 2) {
      return NextResponse.json({ ok: true, message: "Already seeded" });
    }
    const hash = (p: string) => bcrypt.hash(p, 10);
    const adminHash = await hash("Admin123");
    const dirHash = await hash("Director123");
    const opsHash = await hash("Operations123");
    const invHash = await hash("Investor123");

    // settings
    await pool.query(`INSERT INTO settings (key, value, updated_by) VALUES ('major_expense_threshold','10000','system'),('company_name','WESTWAY Taxi & Car Hire','system'),('commission_per_hire','1000','system') ON CONFLICT (key) DO NOTHING`);

    // users: super admin, 3 directors, ops admin
    const users: { id: string; name: string; email: string; role: string; hash: string }[] = [];
    const mkUser = async (name: string, email: string, role: string, h: string) => {
      const r = await pool.query(`INSERT INTO users (name, email, password_hash, role, status) VALUES ($1,$2,$3,$4,'active') RETURNING id`, [name, email, h, role]);
      users.push({ id: r.rows[0].id, name, email, role, hash: h });
      return r.rows[0].id;
    };
    const superId = await mkUser("Westway Super Admin", "admin@westway.co.ke", "super_admin", adminHash);
    const d1 = await mkUser("Daniel Mwangi", "director1@westway.co.ke", "director", dirHash);
    const d2 = await mkUser("Grace Achieng", "director2@westway.co.ke", "director", dirHash);
    const d3 = await mkUser("Peter Kamau", "director3@westway.co.ke", "director", dirHash);
    await mkUser("Faith Njeri", "operations@westway.co.ke", "operations_admin", opsHash);

    // investors
    const investorData = [
      { name: "Samuel Otieno", email: "samuel.otieno@gmail.com", phone: "0722123456", pref: "daily", mpesa: "0722123456" },
      { name: "Mary Wanjiku", email: "mary.wanjiku@gmail.com", phone: "0733987654", pref: "monthly", mpesa: "0733987654" },
      { name: "John Kiprop", email: "john.kiprop@gmail.com", phone: "0720555123", pref: "daily", mpesa: "0720555123" },
      { name: "Lucy Nyambura", email: "lucy.nyambura@gmail.com", phone: "0711223344", pref: "monthly", mpesa: "0711223344" },
      { name: "David Mutiso", email: "david.mutiso@gmail.com", phone: "0733555777", pref: "daily", mpesa: "0733555777" },
      { name: "Ann Chebet", email: "ann.chebet@gmail.com", phone: "0724888999", pref: "monthly", mpesa: "0724888999" },
    ];
    const invIds: { id: string; name: string }[] = [];
    for (const iv of investorData) {
      const r = await pool.query(`INSERT INTO investors (name, email, phone, national_id, payment_preference, bank_details, mpesa_number) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [iv.name, iv.email, iv.phone, String(10000000 + Math.floor(Math.random() * 89999999)), iv.pref, `KCB Account ${Math.floor(Math.random() * 900000 + 100000)}`, iv.mpesa]);
      const id = r.rows[0].id;
      const u = await pool.query(`INSERT INTO users (name, username, email, password_hash, role, investor_id, status) VALUES ($1,$2,$3,$4,'investor',$5,'active') RETURNING id`, [iv.name, iv.email.split("@")[0].toLowerCase(), iv.email, invHash, id]);
      await pool.query(`UPDATE investors SET user_id=$1 WHERE id=$2`, [u.rows[0].id, id]);
      invIds.push({ id, name: iv.name });
    }

    // vehicles
    const vehicleData = [
      { reg: "KDA 123A", make: "Mercedes-Benz", model: "C-Class", year: 2020, colour: "Obsidian Black", cat: "Executive Sedan", price: 4000 },
      { reg: "KDB 456B", make: "BMW", model: "3 Series", year: 2020, colour: "Alpine White", cat: "Executive Sedan", price: 4000 },
      { reg: "KDC 789C", make: "Audi", model: "A4", year: 2021, colour: "Mythos Black", cat: "Executive Sedan", price: 4000 },
      { reg: "KDD 234D", make: "Range Rover", model: "Sport", year: 2021, colour: "Santorini Black", cat: "Luxury SUV", price: 4000 },
      { reg: "KDE 567E", make: "Mercedes-Benz", model: "GLC", year: 2020, colour: "Polar White", cat: "Luxury SUV", price: 4000 },
      { reg: "KDF 890F", make: "BMW", model: "X3", year: 2021, colour: "Carbon Black", cat: "Luxury SUV", price: 4000 },
      { reg: "KDG 345G", make: "Range Rover", model: "Vogue", year: 2022, colour: "Eiger Grey", cat: "Luxury SUV", price: 4000 },
      { reg: "KDH 678H", make: "Audi", model: "Q5", year: 2020, colour: "Navarra Blue", cat: "Luxury SUV", price: 3800 },
      { reg: "KDJ 901J", make: "Mercedes-Benz", model: "V-Class", year: 2019, colour: "Brilliant Silver", cat: "Executive Van", price: 4000 },
      { reg: "KDK 112K", make: "BMW", model: "X5", year: 2021, colour: "Mineral White", cat: "Luxury SUV", price: 4000 },
    ];
    const vehIds: { id: string; reg: string; investor_id: string; price: number }[] = [];
    const statuses = ["active", "active", "active", "active", "parked", "active", "active", "under_service", "active", "active"];
    for (let i = 0; i < vehicleData.length; i++) {
      const vd = vehicleData[i];
      const inv = invIds[i % invIds.length];
      const r = await pool.query(
        `INSERT INTO vehicles (registration_number, make, model, year, colour, category, investor_id, daily_hire_price, vin, insurance_expiry, inspection_expiry, status, date_added, notes, image_url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CURRENT_DATE - INTERVAL '180 days',$13,$14) RETURNING id`,
        [vd.reg, vd.make, vd.model, vd.year, vd.colour, vd.cat, inv.id, vd.price, `JTDBR32E${100000 + i * 137}`, `2026-${String((i % 12) + 1).padStart(2, "0")}-15`, `2026-${String(((i + 5) % 12) + 1).padStart(2, "0")}-20`, statuses[i], `${vd.make} ${vd.model} in excellent condition.`, CAR_IMAGES[i % CAR_IMAGES.length]]
      );
      vehIds.push({ id: r.rows[0].id, reg: vd.reg, investor_id: inv.id, price: vd.price });
    }

    // hires: last 60 days, ~70% utilization
    const methods = ["M-Pesa", "Cash", "Bank Transfer"];
    let hireCount = 0;
    for (let d = 60; d >= 1; d--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - d);
      const ds = dt.toISOString().slice(0, 10);
      for (const v of vehIds) {
        if (Math.random() < 0.72) {
          const commission = 1000;
          const earnings = v.price - commission;
          const m = methods[Math.floor(Math.random() * methods.length)];
          await pool.query(`INSERT INTO hires (vehicle_id, investor_id, hire_date, daily_hire_amount, company_commission, investor_earnings, payment_method, payment_reference, status, recorded_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'confirmed','Faith Njeri')`, [v.id, v.investor_id, ds, v.price, commission, earnings, m, `MP${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 9000 + 1000)}`]);
          hireCount++;
        }
      }
    }
    // ledger for hires (aggregate already implied; add summary entries)
    await pool.query(`INSERT INTO ledger_entries (entry_type, reference, amount, direction, account, description, created_by_name) VALUES ('hire_company_commission','SEED-OPENING',(SELECT COALESCE(SUM(company_commission),0) FROM hires),'credit','company','Seeded hire commissions','system')`);

    // company expenses
    const cexp = [
      { desc: "Office rent - Kenyatta Avenue, December", cat: "Office Rent", amt: 45000 },
      { desc: "Staff salaries - November", cat: "Staff Salaries", amt: 120000 },
      { desc: "Electricity bill - Kenya Power", cat: "Electricity", amt: 8500 },
      { desc: "Internet - Zuku Fibre quarterly", cat: "Internet", amt: 12000 },
      { desc: "Office supplies & printing", cat: "Office Supplies", amt: 6800 },
      { desc: "Facebook & Google marketing", cat: "Marketing", amt: 15000 },
      { desc: "New office laptops (pending approval)", cat: "Equipment", amt: 85000 },
      { desc: "Year-end staff party budget", cat: "Administration", amt: 30000 },
    ];
    for (let i = 0; i < cexp.length; i++) {
      const e = cexp[i];
      const dt = new Date(); dt.setDate(dt.getDate() - (i * 4 + 2));
      let status = "approved";
      let a1 = null, a1n = null;
      if (i >= 6) { status = i === 6 ? "pending_first" : "pending_second"; }
      if (i === 7) { a1 = d1; a1n = "Daniel Mwangi"; }
      await pool.query(`INSERT INTO company_expenses (description, category, amount, expense_date, payment_method, recorded_by_name, status, threshold_at_submit, approver1_id, approver1_name) VALUES ($1,$2,$3,$4,'Bank Transfer','Faith Njeri',$5,10000,$6,$7)`, [e.desc, e.cat, e.amt, dt.toISOString().slice(0, 10), status, a1, a1n]);
    }

    // vehicle expenses
    const vexpCats: [string, string, number][] = [
      ["Full service - oil & filters", "Servicing", 12000],
      ["Brake pads replacement", "Spare Parts", 8500],
      ["New tyres (2 pcs)", "Tyres", 24000],
      ["Comprehensive insurance", "Insurance", 45000],
      ["Fuel top-up", "Fuel", 5000],
      ["Car wash & detailing", "Cleaning", 1500],
      ["NTSA inspection fee", "Inspection", 3000],
      ["Alternator repair", "Repairs", 18000],
    ];
    for (let i = 0; i < 24; i++) {
      const v = vehIds[Math.floor(Math.random() * vehIds.length)];
      const c = vexpCats[Math.floor(Math.random() * vexpCats.length)];
      const dt = new Date(); dt.setDate(dt.getDate() - Math.floor(Math.random() * 55));
      await pool.query(`INSERT INTO vehicle_expenses (vehicle_id, investor_id, description, category, amount, expense_date, payment_method, recorded_by_name, status) VALUES ($1,$2,$3,$4,$5,$6,'Cash','Faith Njeri','confirmed')`, [v.id, v.investor_id, c[0], c[1], c[2], dt.toISOString().slice(0, 10)]);
    }

    // payouts (some daily, one monthly batch last month)
    for (const inv of invIds.slice(0, 3)) {
      for (let k = 0; k < 5; k++) {
        const dt = new Date(); dt.setDate(dt.getDate() - (k * 3 + 1));
        await pool.query(`INSERT INTO payouts (investor_id, amount, payout_type, payout_date, payment_method, reference, recorded_by_name) VALUES ($1,$2,'daily',$3,'M-Pesa',$4,'Faith Njeri')`, [inv.id, 2500 + Math.floor(Math.random() * 3) * 500, dt.toISOString().slice(0, 10), `PO-${Date.now().toString(36).toUpperCase()}${k}${Math.floor(Math.random() * 99)}`]);
      }
    }
    const lastMonth = new Date(); lastMonth.setMonth(lastMonth.getMonth() - 1);
    const ms = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1).toISOString().slice(0, 10);
    const me = new Date(lastMonth.getFullYear(), lastMonth.getMonth() + 1, 0).toISOString().slice(0, 10);
    for (const inv of invIds.slice(3)) {
      await pool.query(`INSERT INTO payouts (investor_id, amount, payout_type, payout_date, payment_method, reference, period_start, period_end, recorded_by_name) VALUES ($1,$2,'monthly',$3,'Bank Transfer',$4,$5,$6,'Faith Njeri')`, [inv.id, 45000 + Math.floor(Math.random() * 20000), me, `MPO-${inv.name.split(" ")[0].toUpperCase()}-${lastMonth.getMonth() + 1}`, ms, me]);
    }

    // maintenance
    const garages = ["AutoServe Westlands", "Kingsway Motors", "Total Energies Service Bay", "Nairobi Auto Clinic"];
    for (let i = 0; i < 10; i++) {
      const v = vehIds[i % vehIds.length];
      const dt = new Date(); dt.setDate(dt.getDate() - (i * 6 + 3));
      const nx = new Date(); nx.setDate(nx.getDate() + (90 - i * 5));
      await pool.query(`INSERT INTO maintenance_records (vehicle_id, maintenance_type, service_date, description, garage, cost, next_service_date, recorded_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,'Faith Njeri')`, [v.id, i % 3 === 0 ? "Service" : i % 3 === 1 ? "Repair" : "Inspection", dt.toISOString().slice(0, 10), `Routine check and parts replacement for ${v.reg}`, garages[i % garages.length], 8000 + i * 1500, nx.toISOString().slice(0, 10)]);
    }

    // bookings
    const customers = [["Brian Ochieng", "0722000111"], ["Kevin Maina", "0733111222"], ["Sarah Wambui", "0711444555"], ["James Njoroge", "0725666777"], ["Car hire - Sarova Hotel guest", "0700888999"]];
    for (let i = 0; i < 8; i++) {
      const v = vehIds[i % vehIds.length];
      const c = customers[i % customers.length];
      const s = new Date(); s.setDate(s.getDate() + i - 2);
      const e = new Date(s); e.setDate(e.getDate() + 3);
      await pool.query(`INSERT INTO bookings (vehicle_id, customer_name, customer_phone, booking_date, hire_start_date, expected_return_date, hire_amount, payment_status, booking_status, payment_method, created_by_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'M-Pesa','Faith Njeri')`, [v.id, c[0], c[1], new Date().toISOString().slice(0, 10), s.toISOString().slice(0, 10), e.toISOString().slice(0, 10), v.price * 3, i % 2 === 0 ? "paid" : "partial", i < 5 ? "active" : "confirmed"]);
    }

    await pool.query(`INSERT INTO audit_logs (actor_name, actor_role, action, entity, entity_id, details) VALUES ('System','system','SEED','database','seed',$1)`, [JSON.stringify({ hires: hireCount })]);
    void superId; void d2; void d3;

    return NextResponse.json({ ok: true, hires: hireCount, message: "Seeded successfully" });
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Seed failed" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const c = await pool.query(`SELECT (SELECT COUNT(*) FROM users) as users, (SELECT COUNT(*) FROM vehicles) as vehicles, (SELECT COUNT(*) FROM hires) as hires`);
    return NextResponse.json(c.rows[0]);
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "err" }, { status: 500 });
  }
}
