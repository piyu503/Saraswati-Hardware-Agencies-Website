# Saraswati Agency — Backend (Express + Supabase)

Backend API and Supabase database layer for the Saraswati Agency catalogue and admin CMS.

## Setup

1. **Create a Supabase project** at https://supabase.com
2. **Run the SQL schema**: Copy `backend/db/schema.sql` into the Supabase SQL Editor and run it.
3. **Create an Admin user**: In Supabase Dashboard → Authentication → Users → Add user (email + password).
4. **Configure environment**:
   ```sh
   cd backend
   cp .env.example .env
   # Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
   ```
5. **Install & Seed**:
   ```sh
   npm install
   npm run seed
   ```
6. **Run the server**:
   ```sh
   npm run dev
   ```

## API Endpoints

- `GET /api/health` — Health check
- `GET /api/public/catalogue` — Public active & published products (**MRP-only** prices)
- `POST /api/admin/login` — Admin login via Supabase Auth
- `GET /api/admin/bootstrap` — Full CMS dataset (protected)
- `PUT/DELETE /api/admin/products/:id` — Product, variant & price management (protected)
- `PUT/DELETE /api/admin/brands/:id` — Brand management (protected)
- `PUT/DELETE /api/admin/categories/:id` — Category management (protected)
- `PUT/DELETE /api/admin/price-types/:id` — Price type management (protected)
- `PUT /api/admin/settings` — Storefront settings (protected)
- `POST /api/admin/upload` — Upload images to Supabase Storage (protected)
