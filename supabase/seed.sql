-- Student Workplace Prep — seed resources
-- Run in the Supabase SQL Editor AFTER schema.sql. Idempotent on title.

-- Remove large/superseded seed rows from the previous seed version.
delete from resources where title in (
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

-- AI/ML Engineer
('Google ML Crash Course: Intro to Machine Learning', 'https://developers.google.com/machine-learning/crash-course/ml-course-intro', 'course', 6, array['AI/ML Engineer'], 'machine-learning'),
('Kaggle Learn: Intro to Machine Learning', 'https://www.kaggle.com/learn/intro-to-machine-learning', 'lab', 3, array['AI/ML Engineer','Data Analyst'], 'machine-learning'),
('Kaggle Learn: Intermediate Machine Learning', 'https://www.kaggle.com/learn/intermediate-machine-learning', 'lab', 4, array['AI/ML Engineer','Data Analyst'], 'machine-learning'),
('NumPy Quickstart', 'https://numpy.org/doc/stable/user/quickstart.html', 'article', 3, array['AI/ML Engineer','Data Analyst'], 'numpy'),
('Pandas Getting Started Tutorials', 'https://pandas.pydata.org/docs/getting_started/intro_tutorials/index.html', 'lab', 5, array['AI/ML Engineer','Data Analyst'], 'pandas'),
('scikit-learn Getting Started', 'https://scikit-learn.org/stable/getting_started.html', 'lab', 4, array['AI/ML Engineer'], 'scikit-learn'),

-- Software Developer
('freeCodeCamp: Basic JavaScript', 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures/#basic-javascript', 'course', 4, array['Software Developer'], 'javascript'),
('MDN: JavaScript Guide (first 3 chapters)', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', 'article', 6, array['Software Developer'], 'javascript'),
('Git Book: Getting Started', 'https://git-scm.com/book/en/v2/Getting-Started-About-Version-Control', 'article', 3, array['Software Developer','Data Analyst','Cybersecurity Analyst'], 'git'),
('GitHub Skills: Introduction to GitHub', 'https://skills.github.com/activities/introduction-to-github', 'lab', 3, array['Software Developer','Cybersecurity Analyst'], 'git'),
('MDN: HTML Basics (Getting started with the web)', 'https://developer.mozilla.org/en-US/docs/Learn/Getting_Started_with_the_web/HTML_Basics', 'article', 2, array['Software Developer'], 'html'),
('Flask Quickstart (Official Docs)', 'https://flask.palletsprojects.com/en/stable/quickstart/', 'lab', 4, array['Software Developer'], 'flask'),

-- Data Analyst
('Kaggle Learn: Data Visualization', 'https://www.kaggle.com/learn/data-visualization', 'lab', 4, array['Data Analyst','AI/ML Engineer'], 'data-viz'),
('Kaggle Learn: Data Cleaning', 'https://www.kaggle.com/learn/data-cleaning', 'lab', 4, array['Data Analyst'], 'data-cleaning'),
('SQLBolt: Interactive SQL Lessons', 'https://sqlbolt.com/', 'course', 6, array['Data Analyst','Software Developer','Cybersecurity Analyst'], 'sql'),
('PostgreSQL Tutorial: Basic Queries', 'https://www.postgresql.org/docs/current/tutorial-sql.html', 'article', 3, array['Data Analyst','Software Developer'], 'sql'),
('Google Sheets: Functions and Formulas Guide', 'https://support.google.com/a/users/answer/9249684', 'article', 2, array['Data Analyst'], 'spreadsheets'),
('freeCodeCamp: Data Visualization with D3 (first module)', 'https://www.freecodecamp.org/learn/data-visualization/#data-visualization-with-d3', 'course', 5, array['Data Analyst'], 'd3'),

-- Cybersecurity Analyst
('OWASP Top 10:2021 Overview', 'https://owasp.org/Top10/Accessible_ZH_CN/', 'article', 4, array['Cybersecurity Analyst','Software Developer'], 'web-security'),
('TryHackMe: Intro to Cyber Security (first path room)', 'https://tryhackme.com/room/introtocybersecurity', 'video', 2, array['Cybersecurity Analyst'], 'security-fundamentals'),
('TryHackMe: Linux Fundamentals 1', 'https://tryhackme.com/room/linuxfundamentalspart1', 'lab', 3, array['Cybersecurity Analyst','Software Developer'], 'linux'),
('TryHackMe: OpenVPN room (practice setup)', 'https://tryhackme.com/room/openvpn', 'lab', 2, array['Cybersecurity Analyst'], 'networking'),
('Linux Journey: Command Line', 'https://linuxjourney.com/lesson/the-shell', 'article', 3, array['Cybersecurity Analyst','Software Developer'], 'linux'),
('Kaggle Learn: Intro to Programming', 'https://www.kaggle.com/learn/intro-to-programming', 'course', 4, array['Cybersecurity Analyst','Data Analyst'], 'python')

on conflict (title) do update set
  url = excluded.url,
  type = excluded.type,
  base_hours = excluded.base_hours,
  role_tags = excluded.role_tags,
  skill_tag = excluded.skill_tag;
