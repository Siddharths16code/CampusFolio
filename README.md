# CAMPUSFOLIO
### A Web-Based University Activity, Attendance and Student Engagement Management System

<p align="center">
  <strong>Minor Project – II | B.Tech Computer Engineering with a Minor Degree</strong><br>
  Fifth Semester | Academic Session 2026–2027
</p>

<p align="center">
  <a href="https://campusfolio-v12-preview.vercel.app/">Live V12 Preview</a> ·
  <a href="https://github.com/Siddharths16code/CampusFolio">GitHub Repository</a>
</p>

---

## 1. Project Overview

**CampusFolio** is a web-based university activity, attendance and student engagement management system developed with an initial focus on the Skill Department of Computer Science (SDCS), Shri Vishwakarma Skill University.

The platform aims to simplify the collection, organisation, verification and reporting of student activity records and attendance-related requests through a centralised digital interface.

It provides role-oriented dashboards and structured workflows for students, Programme Coordinators (PCs), faculty members, chairperson-level reviewers and administrators.

CampusFolio aims to reduce fragmented record keeping, improve the visibility of review processes and make academic activity information easier to manage.

> **Project Status:** V12 Preview – Department-focused development and validation. The preview is intended for demonstration and testing; it is not a declaration of complete university-wide production deployment.

---

## 2. Key Objectives

- Digitise student activity and engagement records.
- Provide a structured interface for activity submissions.
- Organise attendance-related requests through defined review stages.
- Enable course-wise, year-wise and semester-wise record organisation.
- Provide role-oriented dashboards for authorised users.
- Support PDF and Excel report generation.
- Improve the consistency and accessibility of departmental records.
- Establish a foundation for future event indexing and departmental automation.

---

## 3. Major Features

### 3.1 Student Activity Management

Students can use the activity module to submit information about academic and co-curricular participation.

Activity categories may include:

- Technical competitions
- Hackathons
- Workshops
- Seminars
- Guest lectures
- Conferences
- Cultural activities
- Sports activities
- Other approved student engagement activities

The activity submission process is separate from the attendance management workflow.

### 3.2 Attendance Management

CampusFolio provides an attendance management dashboard designed to organise student-initiated attendance requests.

The dashboard supports academic record organisation using:

- Request status
- Course
- Academic year
- Semester

The workflow is designed around defined review responsibilities rather than unrestricted direct modification of records.

### 3.3 Role-Based Dashboards

The project includes role-oriented interfaces for:

| Role | Responsibility |
|---|---|
| Student | Submit activity information and attendance requests |
| Programme Coordinator (PC) | Review course-level requests and perform verification actions |
| Chairperson | Perform department-level review |
| Faculty | Access verified information relevant to mapped courses |
| Administrator | Manage authorised configuration and mappings |

Access to records should be enforced through backend authorisation and database security policies, not merely by hiding frontend controls.

### 3.4 Profile Management

The application includes reusable profile display functionality, including profile-photo presentation where available.

### 3.5 PDF and Excel Reports

CampusFolio supports report generation using:

- **jsPDF** – PDF report generation
- **ExcelJS** – Spreadsheet generation

These reports are intended to support authorised academic review and record keeping.

### 3.6 Academic Organisation

The project includes academic organisation based on course, academic session, year and semester.

The configured academic structure for the 2026–2027 context includes six course groupings and eight semesters per course, giving 48 course-semester combinations.

### 3.7 Event Indexing – Conceptual Organisation

Event indexing provides a structured approach to classifying activity information using attributes such as:

- Event title
- Activity category
- Event date
- Organising body
- Course
- Year and semester
- Academic session
- Participant information
- Verification status

Advanced event catalogue search and automated indexing enhancements are planned for future development. This section describes the intended information model, not a claim that a separate advanced indexing engine is complete.

---

## 4. Attendance Verification Workflow

The intended student-initiated attendance workflow is:

```text
Student
   |
   v
Submit Attendance Request
   |
   v
Programme Coordinator (PC)
   |
   v
Chairperson Review
   |
   v
PC Verification / Remarks
   |
   v
Dispatch to Mapped Faculty
   |
   v
Faculty Access to Verified Information
```

### Workflow Responsibilities

1. **Student:** Submits the attendance-related request with the required information.
2. **PC:** Reviews the request for course-level completeness and relevance.
3. **Chairperson:** Reviews the request and records the applicable decision.
4. **PC:** Performs the subsequent verification and dispatch action.
5. **Faculty:** Accesses verified information relevant to the mapped course.

The final status transitions and permissions are governed by the configured application workflow and backend policies.

---

## 5. Technology Stack

| Technology | Purpose |
|---|---|
| React.js | Frontend user interface |
| Vite | Development server and production build |
| Supabase | Authentication and backend services |
| PostgreSQL | Relational database |
| JavaScript | Application logic |
| ExcelJS | Excel report generation |
| jsPDF | PDF report generation |
| Git | Version control |
| GitHub | Source-code repository |
| Vercel | Preview deployment and hosting |

---

## 6. System Architecture

CampusFolio follows a layered web application architecture.

```text
       USERS
         |
         v
   REACT + VITE
   FRONTEND
         |
         v
 APPLICATION
 WORKFLOWS
         |
         v
 SUPABASE SERVICES
         |
         v
   POSTGRESQL
   DATABASE
         |
         v
 STRUCTURED RECORDS
 AND REPORTING
```

### Architecture Components

- **Frontend:** Displays dashboards, forms, filters and reports.
- **Application layer:** Coordinates user interactions and workflow operations.
- **Backend:** Provides authentication and database connectivity.
- **Database:** Stores structured academic and activity information.
- **Deployment:** Uses GitHub and Vercel for source management and preview hosting.

---

## 7. Database and Security

CampusFolio uses Supabase and PostgreSQL for backend data management.

Important security considerations include:

- Authentication-backed access.
- Role-based application views.
- Row Level Security (RLS) policies.
- Restricted access to administrative operations.
- Course-based faculty mapping.
- Protection of private student information.
- Environment variables for frontend configuration.
- No privileged service-role secrets in client-side code.

Security policies must be validated in the actual deployment environment before production use.

---

## 8. Installation and Local Setup

### Prerequisites

Install the following:

- Node.js
- npm
- Git
- A Supabase project

### Step 1: Clone the Repository

```bash
git clone https://github.com/Siddharths16code/CampusFolio.git
```

### Step 2: Navigate to the Project

```bash
cd CampusFolio
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Create a local environment file such as `.env.local` and configure the required frontend variables:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Use your own authorised Supabase project configuration. Never commit secret credentials or service-role keys to GitHub.

### Step 5: Start the Development Server

```bash
npm run dev
```

The local application is generally available at:

```text
http://localhost:5173
```

### Step 6: Create a Production Build

```bash
npm run build
```

---

## 9. Testing and Validation

The project has undergone iterative development checks.

| Test Area | Recorded Status |
|---|---|
| Profile-photo display | Checked; reported visible |
| Academic term configuration | Configured and reviewed |
| Faculty-course mapping | Configured and reviewed |
| Attendance status filter | Implemented and reviewed |
| Course filter | Implemented and reviewed |
| Year filter | Implemented and reviewed |
| Semester organisation | Implemented and reviewed |
| PDF export | Reported working |
| Excel export | Reported working |
| Vite production build | Completed successfully |
| Git whitespace validation | `git diff --check` passed |
| V12 preview deployment | Deployed on Vercel |

### Further Testing Required

The following areas require additional validation:

- Complete end-to-end attendance workflow.
- Exhaustive role-based access and RLS testing.
- File upload and storage permission testing.
- Invalid input and session-expiry scenarios.
- Large PDF and Excel export testing.
- Mobile and responsive browser testing.
- Production database migration and backup validation.

Testing status should be updated as additional cases are completed.

---

## 10. Deployment

### V12 Preview

**Live Preview:**  
https://campusfolio-v12-preview.vercel.app/

The V12 preview is maintained separately from the original public deployment to support demonstration and validation.

### Original Website

https://campus-folio.vercel.app/

The V12 preview should not be treated as an automatic replacement for the original production website. A production release requires separate review of source changes, environment variables, database migrations, RLS policies and deployment configuration.

---

## 11. Future Development

The following modules and enhancements are planned for future development.

### 11.1 DSW Dashboard

A dedicated Dean/Director of Student Welfare dashboard is planned.

Proposed capabilities include:

- Event creation and management.
- Event date and timing configuration.
- Individual participant selection.
- Event-related review and approval workflow.
- Coordination with chairperson and Programme Coordinators.

**Important:** The DSW dashboard is not fully implemented in the current version.

### 11.2 Automated Monthly Department Magazine

A future magazine automation module may generate a monthly departmental magazine using verified activity records.

The proposed process is:

```text
Verified Activity Records
          |
          v
  Monthly Data Grouping
          |
          v
    Magazine Draft
          |
          v
     Editor Review
          |
          v
  Final Approval
          |
          v
   Magazine Publication
```

This module is planned and is not presented as a completed feature.

### 11.3 Advanced Event Indexing

Future improvements may include:

- Unique event identification.
- Searchable event archives.
- Date-range and category filters.
- Event-wise participation summaries.
- Duplicate-event suggestions.
- Monthly and semester-wise analytics.

### 11.4 Additional Improvements

- Performance optimisation and code splitting.
- Improved file and evidence management.
- Enhanced audit history.
- Better reporting and analytics.
- Responsive interface improvements.
- Controlled expansion to additional departments.

---

## 12. Project Limitations

The current version has the following limitations:

- Initial focus is on the Skill Department of Computer Science.
- The DSW dashboard is not fully developed.
- Automated monthly magazine generation is planned.
- Advanced event catalogue and indexing features require further development.
- Evidence upload edge cases need additional testing.
- Full production security and end-to-end validation remain necessary.

These limitations provide a clear roadmap for subsequent project phases.

---

## 13. Project Information

| Detail | Information |
|---|---|
| Project Name | CampusFolio |
| Project Type | Minor Project – II |
| Programme | B.Tech Computer Engineering with a Minor Degree |
| Semester | Fifth Semester |
| Department | Skill Department of Computer Science |
| University | Shri Vishwakarma Skill University |
| Academic Session | 2026–2027 |
| Project Guide | Ms. Ritu Rana |
| Guide Designation | Skill Assistant Professor |


## 14. Contributors

Developed as a collaborative academic project by the above-mentioned team under the guidance of Ms. Ritu Rana, Skill Assistant Professor.

---

## 15. Acknowledgement

We acknowledge the support and guidance of Shri Vishwakarma Skill University, the Skill Faculty of Engineering and Technology, the Skill Department of Computer Science and our project guide throughout the development of CampusFolio.

We also acknowledge the open-source communities and documentation teams behind React, Vite, Supabase, PostgreSQL, ExcelJS, jsPDF and other technologies used in the project.

---

## 16. License and Usage

This repository is maintained for academic project development and demonstration.

Usage, distribution and modification should follow the repository's applicable license and institutional requirements. If no license file is present, reuse permissions should not be assumed.

---

<p align="center">
  <strong>CAMPUSFOLIO</strong><br>
  Digitising Student Engagement. Organising Academic Records.
</p>
