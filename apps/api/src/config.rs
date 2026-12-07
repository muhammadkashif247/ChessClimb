use anyhow::{bail, Result};

/// Runtime configuration, read from the environment (see `.env.example`).
#[derive(Debug, Clone)]
pub struct Config {
    pub app_env: String,
    pub bind_addr: String,
    pub database_url: String,
    pub chesscom_base_url: String,
    pub chesscom_user_agent: String,
    pub stockfish_path: String,
    pub engine_pool_size: usize,
    pub analysis_depth: u32,
    pub background_depth: u32,
    pub auth_dev_bypass: bool,
    pub sync_interval_hours: i64,
    pub llm_base_url_groq: String,
    pub llm_base_url_openrouter: String,
    pub groq_api_key: String,
    pub openrouter_api_key: String,
    pub groq_models: Vec<String>,
    pub openrouter_models: Vec<String>,
    pub llm_daily_budget: i64,
    pub coach_daily_limit: i64,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        Self::from_lookup(|key| std::env::var(key).ok())
    }

    /// Builds the config from any key lookup; `from_env` uses the process environment.
    pub fn from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Self> {
        let or = |key: &str, default: &str| get(key).unwrap_or_else(|| default.to_string());
        let cfg = Self {
            app_env: or("APP_ENV", "dev"),
            bind_addr: or("BIND_ADDR", "0.0.0.0:8080"),
            database_url: get("DATABASE_URL").ok_or_else(|| anyhow::anyhow!("DATABASE_URL is required"))?,
            chesscom_base_url: or("CHESSCOM_BASE_URL", "https://api.chess.com"),
            chesscom_user_agent: or(
                "CHESSCOM_USER_AGENT",
                "ChessClimb/0.1 (+https://github.com/; contact via site)",
            ),
            stockfish_path: or("STOCKFISH_PATH", "stockfish"),
            engine_pool_size: or("ENGINE_POOL_SIZE", "1").parse()?,
            analysis_depth: or("ANALYSIS_DEPTH", "12").parse()?,
            background_depth: or("BACKGROUND_DEPTH", "10").parse()?,
            auth_dev_bypass: or("AUTH_DEV_BYPASS", "0") == "1",
            sync_interval_hours: or("SYNC_INTERVAL_HOURS", "6").parse()?,
            llm_base_url_groq: or("LLM_BASE_URL_GROQ", "https://api.groq.com/openai/v1"),
            llm_base_url_openrouter: or("LLM_BASE_URL_OPENROUTER", "https://openrouter.ai/api/v1"),
            groq_api_key: or("GROQ_API_KEY", ""),
            openrouter_api_key: or("OPENROUTER_API_KEY", ""),
            groq_models: list(&or("GROQ_MODELS", "openai/gpt-oss-20b,openai/gpt-oss-120b")),
            openrouter_models: list(&or("OPENROUTER_MODELS", "")),
            llm_daily_budget: or("LLM_DAILY_BUDGET", "800").parse()?,
            coach_daily_limit: or("COACH_DAILY_LIMIT", "30").parse()?,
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
        Ok(())
    }
}

/// A comma-separated env list: trimmed, empty items dropped.
fn list(raw: &str) -> Vec<String> {
    raw.split(',').map(str::trim).filter(|s| !s.is_empty()).map(str::to_string).collect()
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
        assert_eq!(cfg.engine_pool_size, 1);
        assert_eq!((cfg.analysis_depth, cfg.background_depth), (12, 10));
    }

    #[test]
    fn prod_refuses_dev_bypass() {
        let env = [("DATABASE_URL", "postgres://x"), ("APP_ENV", "prod"), ("AUTH_DEV_BYPASS", "1")];
        assert!(Config::from_lookup(lookup(&env)).is_err());
    }

    #[test]
    fn model_lists_split_on_commas() {
        let env = [("DATABASE_URL", "postgres://x"), ("OPENROUTER_MODELS", " a:free, ,b:free ")];
        let cfg = Config::from_lookup(lookup(&env)).unwrap();
        assert_eq!(cfg.openrouter_models, vec!["a:free", "b:free"]);
        assert_eq!(cfg.groq_models, vec!["openai/gpt-oss-20b", "openai/gpt-oss-120b"]);
        assert_eq!((cfg.llm_daily_budget, cfg.coach_daily_limit), (800, 30));
    }

    #[test]
    fn dev_allows_dev_bypass() {
        let env = [("DATABASE_URL", "postgres://x"), ("AUTH_DEV_BYPASS", "1")];
        assert!(Config::from_lookup(lookup(&env)).unwrap().auth_dev_bypass);
    }
}
