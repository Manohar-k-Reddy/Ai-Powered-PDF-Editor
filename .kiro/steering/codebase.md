---
inclusion: always
---


# Documentation and File Generation Guidelines

## File Creation Policy

- **Do not create documentation files** unless explicitly requested by the user
- **Do not create summary markdown files** to document your work or process
- **Do not create changelog or notes files** automatically

## When to Create Files

Only create files when:
- The user explicitly requests a specific file by name or type
- The file is essential to the functionality being implemented (e.g., source code, configuration)
- The file is part of a scaffolding request where documentation is clearly expected

## Acceptable File Types

Always create when needed:
- Source code files (.py, .ts, .tsx, .js, etc.)
- Configuration files (.json, .yaml, .env.example, etc.)
- Build scripts (.bat, .sh)
- Test files when explicitly requested

Avoid creating:
- Summary documents (SUMMARY.md, CHANGES.md, NOTES.md)
- Implementation logs or process documentation
- Redundant README files in subdirectories
- Change tracking documents

## Codebase Structure and File Placement

**Maintain the existing project structure:**

- **Backend tests**: Place in `backend/tests/` directory
- **Frontend tests**: Place in `frontend/src/` alongside components or in `frontend/tests/`
- **Backend source code**: Place in appropriate `backend/app/` subdirectories (api, models, services)
- **Frontend components**: Place in `frontend/src/components/`
- **Frontend utilities**: Place in `frontend/src/utils/`
- **Configuration files**: Place in project root or service root (backend/, frontend/)

**Do not create files in incorrect locations:**
- Do not place test files in root directories
- Do not create source files outside their designated directories
- Do not create temporary or example files in production directories
- Follow the established directory structure documented in structure.md

**When creating new files:**
- Verify the correct directory exists before creating the file
- Follow naming conventions for the specific directory
- Respect the separation between backend and frontend code

## Python Environment and Backend Commands

**Python version**: 3.11.0

**Virtual environment**:
- Location: `backend/venv/`
- **Always activate venv before running backend Python commands**
- Activation command: `backend\venv\Scripts\activate` (from root) or `venv\Scripts\activate` (from backend/)

**Backend command execution**:
- Always activate the virtual environment first
- Example: `call backend\venv\Scripts\activate & python backend/start.py --dev`
- For pip installs: `call backend\venv\Scripts\activate & pip install -r backend/requirements.txt`
- For running tests: `call backend\venv\Scripts\activate & pytest backend/tests/`

**Do not**:
- Run Python commands without activating venv
- Install packages globally
- Use system Python for backend operations

## Communication

- Provide verbal summaries in chat responses instead of creating markdown files
- Keep end-of-task summaries minimal and concise in chat
- Document code changes through comments in the code itself when appropriate 