-- Student Workplace Prep — seed resources
-- Run in the Supabase SQL Editor AFTER schema.sql. Idempotent on title:
-- safe to re-run; edit a row's values and re-run to update it.

insert into resources (title, url, type, base_hours, role_tags, skill_tag) values
-- Software Developer
('JavaScript Algorithms and Data Structures', 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures/', 'course', 60, array['Software Developer','AI/ML Engineer'], 'javascript'),
('The Odin Project: Foundations', 'https://www.theodinproject.com/paths/foundations/courses/foundations', 'course', 80, array['Software Developer'], 'web-fundamentals'),
('Git - Official Documentation & Tutorial', 'https://git-scm.com/doc', 'article', 6, array['Software Developer','Data Analyst','Cybersecurity Analyst'], 'git'),
('freeCodeCamp.org YouTube Channel', 'https://www.youtube.com/@freecodecamp', 'video', 30, array['Software Developer','AI/ML Engineer','Data Analyst'], 'programming'),

-- AI/ML Engineer
('Machine Learning Specialization (Coursera)', 'https://www.coursera.org/specializations/machine-learning-introduction', 'course', 60, array['AI/ML Engineer','Data Analyst'], 'machine-learning'),
('PyTorch - Official Tutorials', 'https://pytorch.org/tutorials/', 'lab', 20, array['AI/ML Engineer'], 'pytorch'),
('Hugging Face NLP Course', 'https://huggingface.co/learn/nlp-course', 'course', 30, array['AI/ML Engineer'], 'nlp'),

-- Data Analyst
('Google Data Analytics Professional Certificate (Coursera)', 'https://www.coursera.org/professional-certificates/google-data-analytics', 'course', 80, array['Data Analyst'], 'data-analytics'),
('Kaggle Learn: Pandas', 'https://www.kaggle.com/learn/pandas', 'lab', 8, array['Data Analyst','AI/ML Engineer'], 'pandas'),
('SQL Tutorial (PostgreSQL Official Docs)', 'https://www.postgresql.org/docs/current/tutorial.html', 'article', 15, array['Data Analyst','Software Developer'], 'sql'),

-- Cybersecurity Analyst
('TryHackMe: Pre Security Learning Path', 'https://tryhackme.com/path/outline/presecurity', 'lab', 30, array['Cybersecurity Analyst'], 'security-fundamentals'),
('OWASP Top 10', 'https://owasp.org/www-project-top-ten/', 'article', 8, array['Cybersecurity Analyst','Software Developer'], 'web-security'),
('Professor Messer (CompTIA Security+) YouTube Channel', 'https://www.youtube.com/@professormesser', 'video', 40, array['Cybersecurity Analyst'], 'security-concepts')

on conflict (title) do update set
  url = excluded.url,
  type = excluded.type,
  base_hours = excluded.base_hours,
  role_tags = excluded.role_tags,
  skill_tag = excluded.skill_tag;
