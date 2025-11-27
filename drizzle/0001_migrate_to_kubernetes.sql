-- Migration: Remove freestyle columns and add sandbox columns
-- This migration updates the app_users table to replace freestyle-specific columns with sandbox-specific ones

BEGIN;

-- Add new columns for sandbox management
ALTER TABLE app_users 
ADD COLUMN sandbox_id text,
ADD COLUMN git_access_token text,
ADD COLUMN git_access_token_id text;

-- Copy freestyle data to new columns if needed (optional migration step)
-- UPDATE app_users 
-- SET git_access_token = freestyle_access_token,
--     git_access_token_id = freestyle_access_token_id;

-- Remove freestyle-specific columns
ALTER TABLE app_users 
DROP COLUMN IF EXISTS freestyle_identity,
DROP COLUMN IF EXISTS freestyle_access_token,
DROP COLUMN IF EXISTS freestyle_access_token_id;

COMMIT;
