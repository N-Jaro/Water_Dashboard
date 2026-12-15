-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- ============================================================
-- LAYER 1: MASTER GEOGRAPHIC & LOOKUP TABLES
-- ============================================================

CREATE TABLE "provinces" (
    "id" SERIAL NOT NULL,
    "pcode" TEXT,
    "name_th" TEXT NOT NULL,
    "name_en" TEXT,
    "region" TEXT,
    "zone" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "provinces_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "provinces_pcode_key" ON "provinces"("pcode");
CREATE UNIQUE INDEX "provinces_name_th_key" ON "provinces"("name_th");

CREATE TABLE "districts" (
    "id" SERIAL NOT NULL,
    "province_id" INTEGER NOT NULL,
    "pcode" TEXT,
    "name_th" TEXT NOT NULL,
    "name_en" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "districts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "districts_province_id_fkey" FOREIGN KEY ("province_id") REFERENCES "provinces"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "districts_pcode_key" ON "districts"("pcode");
CREATE UNIQUE INDEX "districts_province_id_name_th_key" ON "districts"("province_id", "name_th");
CREATE INDEX "districts_province_id_idx" ON "districts"("province_id");

CREATE TABLE "subdistricts" (
    "id" SERIAL NOT NULL,
    "district_id" INTEGER NOT NULL,
    "pcode" TEXT,
    "name_th" TEXT NOT NULL,
    "name_en" TEXT,
    "area_sqkm" DOUBLE PRECISION,
    "boundary_geom" geometry(MultiPolygon,4326),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "subdistricts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subdistricts_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "subdistricts_pcode_key" ON "subdistricts"("pcode");
CREATE UNIQUE INDEX "subdistricts_district_id_name_th_key" ON "subdistricts"("district_id", "name_th");
CREATE INDEX "subdistricts_district_id_idx" ON "subdistricts"("district_id");
CREATE INDEX "subdistricts_boundary_geom_gist_idx" ON "subdistricts" USING GIST ("boundary_geom");

CREATE TABLE "villages" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "moo_no" INTEGER NOT NULL,
    "name_th" TEXT NOT NULL,
    "main_watershed_code" TEXT,
    "main_watershed_name" TEXT,
    "sub_watershed_code" TEXT,
    "sub_watershed_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "villages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "villages_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "villages_subdistrict_id_moo_no_key" ON "villages"("subdistrict_id", "moo_no");
CREATE INDEX "villages_subdistrict_id_idx" ON "villages"("subdistrict_id");

CREATE TABLE "water_types" (
    "id" SERIAL NOT NULL,
    "name_th" TEXT NOT NULL,
    "default_ck_form" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "color_hex" TEXT,
    CONSTRAINT "water_types_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "water_types_name_th_key" ON "water_types"("name_th");

CREATE TABLE "problem_categories" (
    "id" SERIAL NOT NULL,
    "name_th" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "color_hex" TEXT,
    CONSTRAINT "problem_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "problem_categories_name_th_key" ON "problem_categories"("name_th");

CREATE TABLE "strategies" (
    "id" SERIAL NOT NULL,
    "strategy_no" INTEGER,
    "name_th" TEXT NOT NULL,
    "color_hex" TEXT,
    CONSTRAINT "strategies_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "strategies_strategy_no_key" ON "strategies"("strategy_no");
CREATE UNIQUE INDEX "strategies_name_th_key" ON "strategies"("name_th");

-- ============================================================
-- LAYER 5 (created early for FK references): MIGRATION AUDIT
-- ============================================================

CREATE TABLE "import_batches" (
    "id" SERIAL NOT NULL,
    "source_type" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_hash" TEXT,
    "subdistrict_id" INTEGER,
    "mode" TEXT NOT NULL DEFAULT 'COMMIT',
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "stats_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "import_batches_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "import_batches_source_type_idx" ON "import_batches"("source_type");
CREATE INDEX "import_batches_created_at_idx" ON "import_batches"("created_at");

CREATE TABLE "import_issues" (
    "id" SERIAL NOT NULL,
    "batch_id" INTEGER NOT NULL,
    "sheet_name" TEXT NOT NULL,
    "row_number" INTEGER,
    "severity" TEXT NOT NULL DEFAULT 'WARNING',
    "field_name" TEXT,
    "raw_value" TEXT,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "import_issues_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "import_issues_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "import_issues_batch_id_idx" ON "import_issues"("batch_id");

-- ============================================================
-- LAYER 2: WATER SOURCES & STORAGE ENTRIES
-- ============================================================

CREATE TABLE "water_sources" (
    "id" SERIAL NOT NULL,
    "ec5_uuid" TEXT,
    "subdistrict_id" INTEGER NOT NULL,
    "village_id" INTEGER,
    "water_type_id" INTEGER,
    "water_type_raw" TEXT,
    "sub_type" TEXT,
    "moo_no" INTEGER,
    "village_name_raw" TEXT,
    "water_name" TEXT NOT NULL,
    "width_m" DOUBLE PRECISION,
    "length_m" DOUBLE PRECISION,
    "depth_m" DOUBLE PRECISION,
    "volume_m3" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "usage" TEXT,
    "usage_desc" TEXT,
    "problem_text" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "geom" geometry(Point,4326),
    "source_code" TEXT,
    "epicollect_project" TEXT,
    "original_image_url" TEXT,
    "local_image_path" TEXT,
    "image_sync_status" TEXT NOT NULL DEFAULT 'NONE',
    "source_origin" TEXT NOT NULL DEFAULT 'CK_EXCEL',
    "is_manually_edited" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "import_batch_id" INTEGER,
    "ec5_created_at" TIMESTAMP(3),
    "ec5_uploaded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "water_sources_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "water_sources_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "water_sources_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_sources_water_type_id_fkey" FOREIGN KEY ("water_type_id") REFERENCES "water_types"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_sources_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "water_sources_ec5_uuid_key" ON "water_sources"("ec5_uuid");
CREATE INDEX "water_sources_subdistrict_id_idx" ON "water_sources"("subdistrict_id");
CREATE INDEX "water_sources_water_type_id_idx" ON "water_sources"("water_type_id");
CREATE INDEX "water_sources_deleted_at_idx" ON "water_sources"("deleted_at");
CREATE INDEX "water_sources_geom_gist_idx" ON "water_sources" USING GIST ("geom");

CREATE TABLE "water_storage_entries" (
    "id" SERIAL NOT NULL,
    "water_source_id" INTEGER,
    "ec5_uuid" TEXT,
    "subdistrict_id" INTEGER NOT NULL,
    "village_id" INTEGER,
    "water_type_id" INTEGER,
    "water_type_raw" TEXT,
    "source_sheet" TEXT,
    "seq_no" TEXT,
    "water_name" TEXT,
    "work_code" TEXT,
    "work_category" TEXT,
    "sub_type" TEXT,
    "project_type" TEXT,
    "responsible_agency" TEXT,
    "condition_status" TEXT,
    "remediation_plan" TEXT,
    "main_watershed_code" TEXT,
    "main_watershed_name" TEXT,
    "sub_watershed_code" TEXT,
    "sub_watershed_name" TEXT,
    "width_m" DOUBLE PRECISION,
    "length_m" DOUBLE PRECISION,
    "depth_m" DOUBLE PRECISION,
    "surface_area_rai" DOUBLE PRECISION,
    "storage_volume_m3" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "official_storage_volume_m3" DOUBLE PRECISION,
    "borehole_diameter_inch" DOUBLE PRECISION,
    "tank_capacity_m3" DOUBLE PRECISION,
    "raw_water_origin" TEXT,
    "flow_status" TEXT,
    "flow_period" TEXT,
    "benefit_rai" DOUBLE PRECISION,
    "benefit_households" INTEGER,
    "benefit_villages" TEXT,
    "remarks" TEXT,
    "extra_attributes" JSONB,
    "external_row_hash" TEXT,
    "deleted_at" TIMESTAMP(3),
    "import_batch_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "water_storage_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "water_storage_entries_water_source_id_fkey" FOREIGN KEY ("water_source_id") REFERENCES "water_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_storage_entries_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "water_storage_entries_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_storage_entries_water_type_id_fkey" FOREIGN KEY ("water_type_id") REFERENCES "water_types"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_storage_entries_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "water_storage_entries_external_row_hash_key" ON "water_storage_entries"("external_row_hash");
CREATE INDEX "water_storage_entries_subdistrict_id_idx" ON "water_storage_entries"("subdistrict_id");
CREATE INDEX "water_storage_entries_water_type_id_idx" ON "water_storage_entries"("water_type_id");
CREATE INDEX "water_storage_entries_water_source_id_idx" ON "water_storage_entries"("water_source_id");
CREATE INDEX "water_storage_entries_ec5_uuid_idx" ON "water_storage_entries"("ec5_uuid");
CREATE INDEX "water_storage_entries_deleted_at_idx" ON "water_storage_entries"("deleted_at");

-- ============================================================
-- LAYER 3: WATER PROBLEMS (CK002) & PROJECT BANK
-- ============================================================

CREATE TABLE "water_problems" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "village_id" INTEGER,
    "problem_category_id" INTEGER,
    "problem_category_raw" TEXT NOT NULL,
    "strategy_id" INTEGER,
    "strategy_raw" TEXT,
    "seq_no" TEXT,
    "problem_area_desc" TEXT,
    "moo_no" INTEGER,
    "village_name_raw" TEXT,
    "affected_area_rai" DOUBLE PRECISION,
    "affected_households" INTEGER,
    "affected_residential" INTEGER,
    "affected_crops_rai" DOUBLE PRECISION,
    "affected_livestock" INTEGER,
    "occurrence_period" TEXT,
    "duration_days" INTEGER,
    "duration_months" DOUBLE PRECISION,
    "remarks" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "geom" geometry(Point,4326),
    "external_row_hash" TEXT,
    "deleted_at" TIMESTAMP(3),
    "import_batch_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "water_problems_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "water_problems_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "water_problems_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_problems_problem_category_id_fkey" FOREIGN KEY ("problem_category_id") REFERENCES "problem_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_problems_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "strategies"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "water_problems_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "water_problems_external_row_hash_key" ON "water_problems"("external_row_hash");
CREATE INDEX "water_problems_subdistrict_id_idx" ON "water_problems"("subdistrict_id");
CREATE INDEX "water_problems_problem_category_id_idx" ON "water_problems"("problem_category_id");
CREATE INDEX "water_problems_deleted_at_idx" ON "water_problems"("deleted_at");
CREATE INDEX "water_problems_geom_gist_idx" ON "water_problems" USING GIST ("geom");

CREATE TABLE "projects" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "village_id" INTEGER,
    "strategy_id" INTEGER,
    "strategy_raw" TEXT,
    "water_source_id" INTEGER,
    "seq_no" TEXT,
    "project_name" TEXT NOT NULL,
    "project_detail" TEXT,
    "water_source_name" TEXT,
    "village_no" TEXT,
    "village_name_raw" TEXT,
    "budget_year" INTEGER,
    "budget_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "expected_benefit" TEXT,
    "responsible_agency" TEXT,
    "supporting_agency" TEXT,
    "remarks" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "geom" geometry(Point,4326),
    "external_row_hash" TEXT,
    "deleted_at" TIMESTAMP(3),
    "import_batch_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "projects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "projects_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "projects_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "projects_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "strategies"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "projects_water_source_id_fkey" FOREIGN KEY ("water_source_id") REFERENCES "water_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "projects_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "projects_external_row_hash_key" ON "projects"("external_row_hash");
CREATE INDEX "projects_subdistrict_id_idx" ON "projects"("subdistrict_id");
CREATE INDEX "projects_strategy_id_idx" ON "projects"("strategy_id");
CREATE INDEX "projects_budget_year_idx" ON "projects"("budget_year");
CREATE INDEX "projects_deleted_at_idx" ON "projects"("deleted_at");
CREATE INDEX "projects_geom_gist_idx" ON "projects" USING GIST ("geom");

-- ============================================================
-- LAYER 4: TAMBON BASELINE SURVEYS (CK008–CK011)
-- ============================================================

CREATE TABLE "tambon_demographics" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "moo_no" INTEGER NOT NULL,
    "village_name" TEXT NOT NULL,
    "households" INTEGER,
    "male_count" INTEGER,
    "female_count" INTEGER,
    "total_count" INTEGER,
    "remarks" TEXT,
    "import_batch_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tambon_demographics_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tambon_demographics_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tambon_demographics_subdistrict_id_moo_no_key" ON "tambon_demographics"("subdistrict_id", "moo_no");

CREATE TABLE "tambon_agriculture" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "moo_no" INTEGER NOT NULL,
    "village_name" TEXT NOT NULL,
    "rice_rai" DOUBLE PRECISION,
    "cassava_rai" DOUBLE PRECISION,
    "rubber_rai" DOUBLE PRECISION,
    "other_crops" JSONB,
    "remarks" TEXT,
    "import_batch_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tambon_agriculture_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tambon_agriculture_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tambon_agriculture_subdistrict_id_moo_no_key" ON "tambon_agriculture"("subdistrict_id", "moo_no");

CREATE TABLE "tambon_livestock" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "moo_no" INTEGER NOT NULL,
    "village_name" TEXT NOT NULL,
    "chicken" INTEGER,
    "duck" INTEGER,
    "pig" INTEGER,
    "buffalo" INTEGER,
    "cattle" INTEGER,
    "goat" INTEGER,
    "other_animals" JSONB,
    "remarks" TEXT,
    "import_batch_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tambon_livestock_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tambon_livestock_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tambon_livestock_subdistrict_id_moo_no_key" ON "tambon_livestock"("subdistrict_id", "moo_no");

CREATE TABLE "tambon_facilities" (
    "id" SERIAL NOT NULL,
    "subdistrict_id" INTEGER NOT NULL,
    "seq_no" TEXT,
    "name" TEXT NOT NULL,
    "facility_type" TEXT,
    "staff_count" INTEGER,
    "moo_no" INTEGER,
    "village_name" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "geom" geometry(Point,4326),
    "remarks" TEXT,
    "external_row_hash" TEXT,
    "import_batch_id" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tambon_facilities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tambon_facilities_subdistrict_id_fkey" FOREIGN KEY ("subdistrict_id") REFERENCES "subdistricts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tambon_facilities_external_row_hash_key" ON "tambon_facilities"("external_row_hash");
CREATE INDEX "tambon_facilities_subdistrict_id_idx" ON "tambon_facilities"("subdistrict_id");
CREATE INDEX "tambon_facilities_geom_gist_idx" ON "tambon_facilities" USING GIST ("geom");
