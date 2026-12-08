//! The lesson content (contract `LessonContent`): as the browser saves it, and as the server returns it.
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LessonDraft {
    pub title: String,
    pub summary: String,
    pub sections: Vec<Section>,
    pub quiz: Vec<QuizItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Section {
    pub heading: String,
    pub body_md: String,
    #[serde(default)]
    pub fen: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct QuizItem {
    pub fen: String,
    pub prompt: String,
    pub solution_uci: Vec<String>,
    pub explanation: String,
}
