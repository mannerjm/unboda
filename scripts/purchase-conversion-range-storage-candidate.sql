-- REVIEW CANDIDATE ONLY: not a Supabase migration and not for production.
-- Existing rows remain untouched. Legacy readers continue to see an unknown
-- time (12:00 placeholder, false) rather than a fabricated exact birth time.
-- Do not allow commercial range-only creation until every downstream consumer
-- understands this versioned precision contract.
begin;
alter table public.profiles
  add column birth_time_precision text,
  add column birth_range_id text,
  add column birth_range_start_minute smallint,
  add column birth_range_end_minute smallint,
  add column birth_range_preview_minute smallint,
  add column birth_range_original_date text,
  add column birth_range_original_calendar text,
  add column birth_range_original_leap boolean,
  add column birth_range_representation text,
  add column birth_range_natal_consistency text;

alter table public.profiles add constraint profiles_birth_range_candidate_check check (
  (
    birth_time_precision is null
    and birth_range_id is null and birth_range_start_minute is null
    and birth_range_end_minute is null and birth_range_preview_minute is null
    and birth_range_original_date is null and birth_range_original_calendar is null
    and birth_range_original_leap is null and birth_range_representation is null
    and birth_range_natal_consistency is null
  )
  or (
    birth_time_precision is not null and birth_time_precision = 'range'
    and birth_time_known is false and birth_time = time '12:00'
    and birth_range_id is not null and birth_range_start_minute is not null
    and birth_range_end_minute is not null and birth_range_preview_minute is not null
    and (birth_range_id,birth_range_start_minute,birth_range_end_minute) in (
      ('early-zi',0,90),('chou',91,210),('yin',211,330),('mao',331,450),
      ('chen',451,570),('si',571,690),('wu',691,810),('wei',811,930),
      ('shen',931,1050),('you',1051,1170),('xu',1171,1290),
      ('hai',1291,1410),('late-zi',1411,1439)
    )
    and birth_range_preview_minute = (birth_range_start_minute + birth_range_end_minute) / 2
    and birth_range_original_date is not null
    and birth_range_original_date ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    and birth_range_original_calendar is not null
    and birth_range_original_calendar in ('solar','lunar')
    and birth_range_original_leap is not null
    and (birth_range_original_calendar = 'lunar' or not birth_range_original_leap)
    and birth_range_representation is not null
    and (
      (birth_range_representation = 'as-entered'
       and birth_range_original_date = to_char(birth_date,'YYYY-MM-DD')
       and birth_range_original_calendar = calendar_type
       and birth_range_original_leap = is_leap_month)
      or
      (birth_range_representation = 'confirmed-solar'
       and birth_range_original_calendar = 'lunar'
       and calendar_type = 'solar' and not is_leap_month)
    )
    and birth_range_natal_consistency is not null
    and birth_range_natal_consistency in ('invariant','variable')
  )
);
-- The exact/unknown/legacy state of existing rows is derived from the old
-- birth_time_known field when precision is NULL. No historical backfill.
-- Real lunar-to-solar equivalence and natal consistency require the existing
-- server validation; SQL validates representation, not calendar astronomy.
commit;
