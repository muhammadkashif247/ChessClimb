-- Sign in on another device: a signed-in device issues a one-time code, another device redeems it.
create table device_codes (
  code_hash bytea primary key,           -- sha256 of the normalised code (uppercase, no dash)
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
