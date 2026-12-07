//! OpenAI-compatible LLM client: provider chain, JSON repair, daily budget and fact-keyed cache (spec 03).
pub mod cache;
mod client;
mod provider;
pub mod schemas;
pub mod usage;

pub use client::{LlmClient, LlmError, Message};
