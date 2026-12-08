use anyhow::{bail, Result};

/// Runtime configuration, read from the environment (see `.env.example`).
#[derive(Debug, Clone)]
pub struct Config {
    pub app_env: String,
    pub bind_addr: String,
    pub database_url: String,
    pub db_max_connections: u32,
    pub chesscom_base_url: String,
    pub chesscom_user_agent: String,
    pub auth_dev_bypass: bool,
    pub sync_interval_hours: i64,
    /// Time budget for one `/sync/step` call: more months are fetched while they fit (spec 15).
    pub sync_step_budget_ms: u64,
    /// `X-Api-Secret` the BFF sends. Empty disables the check (dev and test only).
    pub api_shared_secret: String,
    /// `Authorization: Bearer` secret for `GET /v1/cron/daily`. Empty means the cron always refuses.
    pub cron_secret: String,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        Self::from_lookup(|key| std::env::var(key).ok())
    }

    /// Builds the config from any key lookup; `from_env` uses the process environment.
    pub fn from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Self> {
        let or = |key: &str, default: &str| get(key).unwrap_or_else(|| default.to_string());
        // Vercel sets VERCEL on every deployment. Anything but a prod env there is refused at start.
        if get("VERCEL").is_some() && or("APP_ENV", "dev") != "prod" {
            bail!("VERCEL is set but APP_ENV is not prod: refusing to start a non-prod API on Vercel");
        }
        let cfg = Self {
            app_env: or("APP_ENV", "dev"),
            bind_addr: or("BIND_ADDR", "0.0.0.0:8080"),
            database_url: get("DATABASE_URL").ok_or_else(|| anyhow::anyhow!("DATABASE_URL is required"))?,
            db_max_connections: or("DB_MAX_CONNECTIONS", "5").parse()?,
            chesscom_base_url: or("CHESSCOM_BASE_URL", "https://api.chess.com"),
            chesscom_user_agent: or(
                "CHESSCOM_USER_AGENT",
                "ChessClimb/0.1 (+https://github.com/; contact via site)",
            ),
            auth_dev_bypass: or("AUTH_DEV_BYPASS", "0") == "1",
            sync_interval_hours: or("SYNC_INTERVAL_HOURS", "6").parse()?,
            sync_step_budget_ms: or("SYNC_STEP_BUDGET_MS", "8000").parse()?,
            api_shared_secret: or("API_SHARED_SECRET", ""),
            cron_secret: or("CRON_SECRET", ""),
        };
        cfg.validate()?;
        Ok(cfg)
    }

    pub fn validate(&self) -> Result<()> {
        if !matches!(self.app_env.as_str(), "dev" | "test" | "prod") {
            bail!("APP_ENV must be dev, test or prod, got {}", self.app_env);
        }
        if self.app_env == "prod" && self.auth_dev_bypass {
            bail!("AUTH_DEV_BYPASS=1 is not allowed when APP_ENV=prod");
        }
        if self.db_max_connections == 0 {
            bail!("DB_MAX_CONNECTIONS must be at least 1");
        }
        if self.app_env == "prod" && self.api_shared_secret.is_empty() {
            bail!("API_SHARED_SECRET is required when APP_ENV=prod");
        }
        if self.app_env == "prod" && self.cron_secret.is_empty() {
            bail!("CRON_SECRET is required when APP_ENV=prod");
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lookup<'a>(pairs: &'a [(&'a str, &'a str)]) -> impl Fn(&str) -> Option<String> + 'a {
        move |key| pairs.iter().find(|(k, _)| *k == key).map(|(_, v)| v.to_string())
    }

    #[test]
    fn defaults_apply_when_unset() {
        let cfg = Config::from_lookup(lookup(&[("DATABASE_URL", "postgres://x")])).unwrap();
        assert_eq!(cfg.app_env, "dev");
        assert_eq!(cfg.chesscom_base_url, "https://api.chess.com");
        assert!(!cfg.auth_dev_bypass);
        assert_eq!(cfg.db_max_connections, 5);
        assert_eq!(cfg.sync_step_budget_ms, 8000);
    }

    #[test]
    fn prod_refuses_dev_bypass() {
        let env = [("DATABASE_URL", "postgres://x"), ("APP_ENV", "prod"), ("AUTH_DEV_BYPASS", "1")];
        assert!(Config::from_lookup(lookup(&env)).is_err());
    }

    #[test]
    fn pool_size_is_read_and_must_be_positive() {
        let env = [("DATABASE_URL", "postgres://x"), ("DB_MAX_CONNECTIONS", "2")];
        assert_eq!(Config::from_lookup(lookup(&env)).unwrap().db_max_connections, 2);
        let zero = [("DATABASE_URL", "postgres://x"), ("DB_MAX_CONNECTIONS", "0")];
        assert!(Config::from_lookup(lookup(&zero)).is_err());
    }

    #[test]
    fn prod_requires_both_secrets() {
        let base = [("DATABASE_URL", "postgres://x"), ("APP_ENV", "prod")];
        assert!(Config::from_lookup(lookup(&base)).is_err());
        let api_only = [base[0], base[1], ("API_SHARED_SECRET", "a")];
        assert!(Config::from_lookup(lookup(&api_only)).is_err());
        let both = [base[0], base[1], ("API_SHARED_SECRET", "a"), ("CRON_SECRET", "c")];
        let cfg = Config::from_lookup(lookup(&both)).unwrap();
        assert_eq!(cfg.api_shared_secret, "a");
        assert_eq!(cfg.cron_secret, "c");
    }

    #[test]
    fn dev_and_test_run_without_secrets() {
        for env in ["dev", "test"] {
            let pairs = [("DATABASE_URL", "postgres://x"), ("APP_ENV", env)];
            let cfg = Config::from_lookup(lookup(&pairs)).unwrap();
            assert!(cfg.api_shared_secret.is_empty());
            assert!(cfg.cron_secret.is_empty());
        }
    }

    #[test]
    fn vercel_refuses_non_prod_env() {
        let dev = [("DATABASE_URL", "postgres://x"), ("VERCEL", "1")];
        let err = Config::from_lookup(lookup(&dev)).unwrap_err();
        assert!(err.to_string().contains("VERCEL"));
        let test_env = [("DATABASE_URL", "postgres://x"), ("VERCEL", "1"), ("APP_ENV", "test")];
        assert!(Config::from_lookup(lookup(&test_env)).is_err());
    }

    #[test]
    fn vercel_allows_prod_env() {
        let env = [
            ("DATABASE_URL", "postgres://x"),
            ("VERCEL", "1"),
            ("APP_ENV", "prod"),
            ("API_SHARED_SECRET", "a"),
            ("CRON_SECRET", "c"),
        ];
        assert_eq!(Config::from_lookup(lookup(&env)).unwrap().app_env, "prod");
    }

    #[test]
    fn dev_allows_dev_bypass() {
        let env = [("DATABASE_URL", "postgres://x"), ("AUTH_DEV_BYPASS", "1")];
        assert!(Config::from_lookup(lookup(&env)).unwrap().auth_dev_bypass);
    }
}
