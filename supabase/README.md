# MapNow database

Use the pinned Supabase CLI with an explicit target. The local configuration in `supabase/config.jsonc` is for loopback development. Production Auth and API settings live in [deploy/hosted](../deploy/hosted/supabase/config.jsonc). Never push the local profile to a hosted project.

The launch project is [map-now in Sydney](https://supabase.com/dashboard/project/khqrshlvbdbhxxekwppv). Check the reference and the workspace before running any hosted command. Keep credentials, Auth identities and customer enquiries outside the repository.

| Migration | Purpose |
|---|---|
| 20261225211411 | Project and actor scope, private buckets, PostGIS area calculation and fictional Studio scenarios |
| 20261227132047 | Invited training, active-session and MFA checks, project state and immutable archives |
| 20261227132132 | Business enquiries, duplicate suppression and quota checks |
| 20261227143628 | Empty migration already recorded by the CLI. Retain for history alignment |
| 20261227143714 | Separate enquiry operator permission, status and removal, explicit defaults and indexes |

The exposed schema is `api`. The functions there run as the caller. Other schemas hold the private implementations and tables. Unexposed tables with RLS enabled and no public policy intentionally default to denial. Empty indexes can appear as unused immediately after launch. Review Supabase issues after each migration.

From the MapNow root, inspect the [CLI v3 configuration diff](https://supabase.com/docs/guides/local-development/config-as-code) before a hosted update.

```powershell
$ref = 'khqrshlvbdbhxxekwppv'
npx supabase migration list --remote=$ref
npx supabase db push --remote=$ref --skip-vault --dry-run
npx supabase config diff --workdir deploy/hosted --remote=$ref
```

Use `npx supabase migration new descriptive_name` for changes. Test the migration locally, review grants and the exact diff, then apply only reviewed migrations with `db push --remote=$ref --skip-vault`. Review Auth settings separately before using `config push --workdir deploy/hosted --remote=$ref`. Never rebuild an applied migration, reset this database or copy a service key into Vercel. The [operating procedure](../docs/launch/pilot.md) covers access, isolation and the public release.
