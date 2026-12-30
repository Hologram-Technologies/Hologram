#![forbid(unsafe_code)]
use hologram_kernel_command::{Adt8 as Request, Adt1 as Event, Adt0 as Session, Adt3 as Failure, Adt4 as Kind, Adt2 as Start, Bytes, List};

use std::env;

use std::io::{Error, ErrorKind, IsTerminal, Write};

use std::{io, process};

use std::thread::Builder;

pub struct World { files: Files, procs: Procs }

pub fn failure(error: Error) -> Failure { let kind = match error.kind() { ErrorKind::NotFound => Kind::C0, ErrorKind::AlreadyExists => Kind::C1, ErrorKind::PermissionDenied => Kind::C2, _ => Kind::C3, }; Failure::C0(kind, Bytes::lit(error.to_string().as_bytes())) }

pub fn done(result: Result<(), Error>) -> Event { match result { Ok(_) => Event::C2(Ok(())), Err(error) => Event::C2(Err(failure(error))), } }

pub fn refuse() -> Event { Event::C2(Err(Failure::C0(Kind::C3, Bytes::lit("refused".as_bytes())))) }

pub fn bytes_of(items: Vec<Vec<u8>>) -> List<Bytes> { let mut out: List<Bytes> = List::nil(); let mut rest = items; while let Some(last) = rest.pop() { out = List::cons(Bytes::lit(&last), out); }; out }

pub fn waited_of(items: Vec<(u64, Option<i32>)>) -> List<(u64, Option<i32>)> { let mut out: List<(u64, Option<i32>)> = List::nil(); let mut rest = items; while let Some(last) = rest.pop() { out = List::cons(last, out); }; out }

pub fn pairs_of(items: Vec<(Vec<u8>, Vec<u8>)>) -> List<(Bytes, Bytes)> { let mut out: List<(Bytes, Bytes)> = List::nil(); let mut rest = items; while let Some(last) = rest.pop() { out = List::cons((Bytes::lit(&last.0), Bytes::lit(&last.1)), out); }; out }

pub fn start() -> Event { let mut arguments: Vec<Vec<u8>> = Vec::new(); for argument in env::args_os().skip(1) { arguments.push(argument.into_encoded_bytes()); }; let directory = match env::current_dir() { Ok(found) => Ok(Bytes::lit(&found.into_os_string().into_encoded_bytes())), Err(error) => Err(failure(error)), }; let executable = match env::current_exe() { Ok(found) => Ok(Bytes::lit(&found.into_os_string().into_encoded_bytes())), Err(error) => Err(failure(error)), }; let mut environment: Vec<(Vec<u8>, Vec<u8>)> = Vec::new(); for pair in env::vars_os() { environment.push((pair.0.into_encoded_bytes(), pair.1.into_encoded_bytes())); }; Event::C0(Start::C0(bytes_of(arguments), directory, executable, pairs_of(environment), io::stderr().is_terminal())) }

pub fn perform(world: &mut World, request: Request) -> Event { match request { Request::C0(path) => files_read(&path), Request::C1(path, data) => files_write(&path, &data), Request::C2(path) => files_list(&path), Request::C3(path) => files_stat(&path), Request::C4(path) => files_create_dir(&path), Request::C5(path) => files_remove_file(&path), Request::C6(path) => files_remove_tree(&path), Request::C7(from, to) => files_rename(&from, &to), Request::C8(path) => files_canonical(&path), Request::C9(path) => files_lock(&mut world.files, &path), Request::C10(spec) => process_spawn(&mut world.procs, spec), Request::C11(handles, limit) => process_wait(&mut world.procs, handles, limit), Request::C12(handle) => process_stop(&mut world.procs, handle), Request::C13(_, _, _) => refuse(), } }

pub fn leave(status: u8, output: &Bytes, errors: &Bytes) -> i32 { let _ = io::stdout().write_all(output.octets()); let _ = io::stdout().flush(); let _ = io::stderr().write_all(errors.octets()); let _ = io::stderr().flush(); i32::from(status) }

pub fn overflowed() -> i32 { let _ = io::stderr().write_all("lexlean: arithmetic overflow in the program".as_bytes()); 70 }

pub fn drive() -> i32 { let mut world = World { files: Files::start(), procs: Procs::start() }; let mut state: Option<Session> = None; let mut event = start(); loop { match next(state, event) { Ok((kept, request)) => { state = Some(kept); match request { Request::C13(status, output, errors) => return leave(status, &output, &errors), other => { event = perform(&mut world, other); }, } }, Err(_) => return overflowed(), } } }

pub fn main() { match Builder::new().stack_size(1073741824).spawn(drive) { Ok(running) => match running.join() { Ok(code) => process::exit(code), Err(_) => process::exit(70), }, Err(_) => process::exit(70), } }

use hologram_kernel_command::{R, run as entry};

pub fn next(state: Option<Session>, event: Event) -> R<(Session, Request)> { entry(state, event) }

use hologram_kernel_command::{Str, Adt5 as Entry, Adt6 as Shape};

use std::fs;

use std::fs::{File, Metadata};

#[cfg(unix)]
use std::os::unix::fs::MetadataExt;

pub struct Files { locks: Vec<File> }

impl Files {
    pub fn start() -> Files { Files { locks: Vec::new() } }
}

pub fn files_read(path: &Str) -> Event { match fs::read(path.text()) { Ok(data) => Event::C1(Ok(Bytes::lit(&data))), Err(error) => Event::C1(Err(failure(error))), } }

pub fn files_write(path: &Str, data: &Bytes) -> Event { done(fs::write(path.text(), data.octets())) }

pub fn files_list(path: &Str) -> Event { match fs::read_dir(path.text()) { Ok(entries) => { let mut out: Vec<Vec<u8>> = Vec::new(); for found in entries { match found { Ok(item) => out.push(item.file_name().into_encoded_bytes()), Err(error) => return Event::C3(Err(failure(error))), } }; out.sort(); Event::C3(Ok(bytes_of(out))) }, Err(error) => Event::C3(Err(failure(error))), } }

#[cfg(unix)]
pub fn identity(meta: &Metadata) -> Option<(u64, u64)> { Some((meta.dev(), meta.ino())) }

#[cfg(not(unix))]
pub fn identity(_meta: &Metadata) -> Option<(u64, u64)> { None }

pub fn files_stat(path: &Str) -> Event { match fs::symlink_metadata(path.text()) { Ok(meta) => { let shape = match (meta.is_symlink(), meta.is_file(), meta.is_dir()) { (true, _, _) => Shape::C2, (_, true, _) => Shape::C0, (_, _, true) => Shape::C1, _ => Shape::C3, }; Event::C4(Ok(Entry::C0(shape, meta.len(), identity(&meta)))) }, Err(error) => Event::C4(Err(failure(error))), } }

pub fn files_create_dir(path: &Str) -> Event { done(fs::create_dir_all(path.text())) }

pub fn files_remove_file(path: &Str) -> Event { done(fs::remove_file(path.text())) }

pub fn files_remove_tree(path: &Str) -> Event { done(fs::remove_dir_all(path.text())) }

pub fn files_rename(from: &Str, to: &Str) -> Event { done(fs::rename(from.text(), to.text())) }

pub fn files_canonical(path: &Str) -> Event { match fs::canonicalize(path.text()) { Ok(found) => Event::C5(Ok(Bytes::lit(&found.into_os_string().into_encoded_bytes()))), Err(error) => Event::C5(Err(failure(error))), } }

pub fn files_lock(files: &mut Files, path: &Str) -> Event { match File::create(path.text()) { Ok(file) => match file.lock() { Ok(_) => { files.locks.push(file); Event::C2(Ok(())) }, Err(error) => Event::C2(Err(failure(error))), }, Err(error) => Event::C2(Err(failure(error))), } }

use hologram_kernel_command::Adt9 as Spec;

pub struct Procs;

impl Procs {
    pub fn start() -> Procs { Procs }
}

pub fn process_spawn(_procs: &mut Procs, _spec: Spec) -> Event { refuse() }

pub fn process_wait(_procs: &mut Procs, _handles: List<u64>, _limit: u64) -> Event { refuse() }

pub fn process_stop(_procs: &mut Procs, _handle: u64) -> Event { refuse() }
