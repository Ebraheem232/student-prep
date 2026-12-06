-- Student Workplace Prep — seed resources (v3)
-- Run in the Supabase SQL Editor AFTER schema.sql. Idempotent on title.
-- Policy: only stable top-level URLs (course front pages, doc section roots),
-- never deep anchors or guessed room/lesson slugs.

-- Remove superseded rows from earlier seed versions.
delete from resources where title in (
  -- renamed or dropped in v3
  'Pandas Getting Started Tutorials',
  'MDN: JavaScript Guide (first 3 chapters)',
  'Google ML Crash Course: Intro to Machine Learning',
  'freeCodeCamp: Basic JavaScript',
  'MDN: HTML Basics (Getting started with the web)',
  'PostgreSQL Tutorial: Basic Queries',
  'Google Sheets: Functions and Formulas Guide',
  'freeCodeCamp: Data Visualization with D3 (first module)',
  'OWASP Top 10:2021 Overview',
  'TryHackMe: Intro to Cyber Security (first path room)',
  'TryHackMe: Linux Fundamentals 1',
  'TryHackMe: OpenVPN room (practice setup)',
  'Linux Journey: Command Line',
  'Kaggle Learn: Intro to Programming',
  -- old large items from the first seed, in case they were kept
  'JavaScript Algorithms and Data Structures',
  'The Odin Project: Foundations',
  'freeCodeCamp.org YouTube Channel',
  'Machine Learning Specialization (Coursera)',
  'PyTorch - Official Tutorials',
  'Hugging Face NLP Course',
  'Google Data Analytics Professional Certificate (Coursera)',
  'Professor Messer (CompTIA Security+) YouTube Channel'
);

insert into resources (title, url, type, base_hours, role_tags, skill_tag) values

-- AI/ML Engineer (6 incl. shared Pandas)
('Google ML Crash Course (core modules)', 'https://developers.google.com/machine-learning/crash-course', 'course', 8, array['AI/ML Engineer'], 'machine-learning'),
('Kaggle Learn: Intro to Machine Learning', 'https://www.kaggle.com/learn/intro-to-machine-learning', 'lab', 3, array['AI/ML Engineer'], 'machine-learning'),
('Kaggle Learn: Intermediate Machine Learning', 'https://www.kaggle.com/learn/intermediate-machine-learning', 'lab', 4, array['AI/ML Engineer'], 'machine-learning'),
('NumPy Quickstart', 'https://numpy.org/doc/stable/user/quickstart.html', 'article', 3, array['AI/ML Engineer'], 'numpy'),
('scikit-learn Getting Started', 'https://scikit-learn.org/stable/getting_started.html', 'lab', 4, array['AI/ML Engineer'], 'scikit-learn'),
('Kaggle Learn: Pandas', 'https://www.kaggle.com/learn/pandas', 'lab', 4, array['AI/ML Engineer','Data Analyst'], 'pandas'),

-- Software Developer (6 incl. shared Git)
('freeCodeCamp: JavaScript certification (first section)', 'https://www.freecodecamp.org/learn', 'course', 6, array['Software Developer'], 'javascript'),
('MDN: JavaScript Guide (first chapters)', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', 'article', 6, array['Software Developer'], 'javascript'),
('MDN: Learn Web Development (start with HTML basics)', 'https://developer.mozilla.org/en-US/docs/Learn_web_development', 'article', 4, array['Software Developer'], 'html'),
('Git Book: Getting Started', 'https://git-scm.com/book/en/v2', 'article', 3, array['Software Developer','Cybersecurity Analyst'], 'git'),
('GitHub Skills: Introduction to GitHub', 'https://skills.github.com/', 'lab', 3, array['Software Developer'], 'git'),
('Flask Quickstart (Official Docs)', 'https://flask.palletsprojects.com/en/stable/quickstart/', 'lab', 4, array['Software Developer'], 'flask'),

-- Data Analyst (6)
('Kaggle Learn: Intro to SQL', 'https://www.kaggle.com/learn/intro-to-sql', 'course', 4, array['Data Analyst','Cybersecurity Analyst'], 'sql'),
('SQLBolt: Interactive SQL Lessons', 'https://sqlbolt.com/', 'course', 6, array['Data Analyst'], 'sql'),
('Kaggle Learn: Data Cleaning', 'https://www.kaggle.com/learn/data-cleaning', 'lab', 4, array['Data Analyst'], 'data-cleaning'),
('Kaggle Learn: Data Visualization', 'https://www.kaggle.com/learn/data-visualization', 'lab', 4, array['Data Analyst'], 'data-viz'),
('Kaggle Learn: Python', 'https://www.kaggle.com/learn/python', 'course', 4, array['Data Analyst','Cybersecurity Analyst'], 'python'),

-- Cybersecurity Analyst (6 incl. shared Git/SQL/Python)
('OWASP Top 10: read the 2021 list', 'https://owasp.org/www-project-top-ten/', 'article', 4, array['Cybersecurity Analyst'], 'web-security'),
('TryHackMe: Pre Security path (beginner rooms)', 'https://tryhackme.com/path/outline/presecurity', 'lab', 8, array['Cybersecurity Analyst'], 'security-fundamentals'),
('Linux Journey: Command Line course', 'https://linuxjourney.com/', 'article', 3, array['Cybersecurity Analyst'], 'linux')

on conflict (title) do update set
  url = excluded.url,
  type = excluded.type,
  base_hours = excluded.base_hours,
  role_tags = excluded.role_tags,
  skill_tag = excluded.skill_tag;
