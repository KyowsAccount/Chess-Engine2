//! Conversa com um motor UCI como programa separado (stdin/stdout), sem FFI.
//!
//! A saída do motor é lida por uma thread própria e entregue por um canal.
//! Assim, esperar uma resposta tem prazo: um motor travado ou que caiu vira
//! um erro detectável, e não uma ferramenta pendurada para sempre.

use std::fmt;
use std::io::{self, BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug)]
pub enum EngineError {
    Io(io::Error),
    /// Nenhuma resposta esperada dentro do prazo.
    Timeout,
    /// O motor fechou a saída (caiu ou terminou).
    Closed,
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            EngineError::Io(e) => write!(f, "erro de E/S: {e}"),
            EngineError::Timeout => write!(f, "sem resposta no prazo (travou)"),
            EngineError::Closed => write!(f, "o motor encerrou ou caiu"),
        }
    }
}

impl From<io::Error> for EngineError {
    fn from(e: io::Error) -> Self {
        EngineError::Io(e)
    }
}

pub struct UciEngine {
    pub name: String,
    /// Nomes das opções que o motor anunciou depois de `uci`.
    pub options: Vec<String>,
    child: Child,
    stdin: ChildStdin,
    lines: Receiver<String>,
}

impl UciEngine {
    /// Inicia o programa e faz o aperto de mão UCI (`uci`/`uciok`, `isready`/`readyok`).
    pub fn start(path: &Path) -> Result<Self, EngineError> {
        let mut child = Command::new(path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        let stdin = child.stdin.take().expect("stdin pedido como pipe");
        let stdout = child.stdout.take().expect("stdout pedido como pipe");

        let (tx, lines) = mpsc::channel();
        thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                if tx.send(line).is_err() {
                    break;
                }
            }
        });

        let mut engine =
            UciEngine { name: path.display().to_string(), options: Vec::new(), child, stdin, lines };
        engine.send("uci")?;
        for line in engine.read_until("uciok", Duration::from_secs(5))? {
            if let Some(name) = line.strip_prefix("id name ") {
                engine.name = name.trim().to_string();
            } else if let Some(rest) = line.strip_prefix("option name ") {
                if let Some((name, _)) = rest.split_once(" type ") {
                    engine.options.push(name.trim().to_string());
                }
            }
        }
        engine.sync()?;
        Ok(engine)
    }

    pub fn send(&mut self, cmd: &str) -> Result<(), EngineError> {
        writeln!(self.stdin, "{cmd}")?;
        self.stdin.flush()?;
        Ok(())
    }

    /// Nome oficial da opção (como o motor a anunciou), ignorando maiúsculas.
    pub fn canonical_option(&self, name: &str) -> Option<&str> {
        self.options.iter().map(String::as_str).find(|o| o.eq_ignore_ascii_case(name.trim()))
    }

    /// Manda `setoption`. Um motor UCI ignora em silêncio opções que não conhece, e
    /// um erro de digitação passaria despercebido e invalidaria a medição; por isso
    /// o nome precisa estar entre os anunciados.
    pub fn set_option(&mut self, name: &str, value: &str) -> Result<(), String> {
        let canonical = self
            .canonical_option(name)
            .ok_or_else(|| {
                format!("{}: a opção {name:?} não existe (opções: {})", self.name, self.options.join(", "))
            })?
            .to_string();
        self.send(&format!("setoption name {canonical} value {value}")).map_err(|e| e.to_string())?;
        self.sync().map_err(|e| e.to_string())
    }

    /// `isready` e espera `readyok`.
    pub fn sync(&mut self) -> Result<(), EngineError> {
        self.send("isready")?;
        self.read_until("readyok", Duration::from_secs(5))?;
        Ok(())
    }

    /// Lê linhas até uma que comece com `prefix` (inclusive). Devolve todas as lidas.
    pub fn read_until(&self, prefix: &str, timeout: Duration) -> Result<Vec<String>, EngineError> {
        let deadline = Instant::now() + timeout;
        let mut seen = Vec::new();
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            match self.lines.recv_timeout(left) {
                Ok(line) => {
                    let done = line.starts_with(prefix);
                    seen.push(line);
                    if done {
                        return Ok(seen);
                    }
                }
                Err(RecvTimeoutError::Timeout) => return Err(EngineError::Timeout),
                Err(RecvTimeoutError::Disconnected) => return Err(EngineError::Closed),
            }
        }
    }
}

impl UciEngine {
    /// Junta tudo que o motor imprimir durante `dur`, sem esperar nada em especial.
    pub fn collect_for(&self, dur: Duration) -> Vec<String> {
        let deadline = Instant::now() + dur;
        let mut lines = Vec::new();
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return lines;
            }
            match self.lines.recv_timeout(left) {
                Ok(line) => lines.push(line),
                Err(_) => return lines,
            }
        }
    }

    /// O processo terminou sozinho dentro do prazo?
    pub fn wait_exit(&mut self, timeout: Duration) -> bool {
        let end = Instant::now() + timeout;
        loop {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                return true;
            }
            if Instant::now() >= end {
                return false;
            }
            thread::sleep(Duration::from_millis(5));
        }
    }
}

impl Drop for UciEngine {
    fn drop(&mut self) {
        let _ = self.send("quit");
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
