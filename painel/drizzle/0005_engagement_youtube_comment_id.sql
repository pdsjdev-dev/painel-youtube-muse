-- ID do comentário no YouTube para a resposta aprovada ir ao comentário
-- certo. Coluna nova com default vazio: linhas existentes são preservadas
-- (comentários antigos/manuais ficam sem ID e o agente para e pede
-- confirmação em vez de adivinhar).
ALTER TABLE engagement ADD COLUMN youtube_comment_id text NOT NULL DEFAULT '';
