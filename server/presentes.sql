-- Lista de presentes. Roda a cada início do servidor, depois do schema.sql: este arquivo manda no banco.
-- Um presente com o mesmo título é atualizado, não duplicado. Trocar o título cria outro, e apagar a linha
-- daqui não tira do site: nesses casos, desative o antigo com um update presente set ativo = false no fim.
-- valor_centavos = 0 aparece como [VALOR] no site.
-- Fotos: Pexels (licença gratuita, sem crédito obrigatório), ids 18112460, 38280607, 36584493, 30147880, 6578833,
-- 31658716, 7009473, 6538616, 3943735, 5537954, 8508488, 9072242,
-- 9316989, 36863743, 6550860, 6567428,
-- 6603474, 12673656, 36720624, 6337032,
-- 33808637, 12911212, 6013492, 4760316, 7062061, 28550546.
-- Ivete: Wikimedia Commons, "Ivete Sangalo in 2016 (5)", domínio público. Léo Santana: Wikimedia Commons,
-- "2023-10-08 Show Léo Santana LII Expofeira do Amapá 04", CC BY 3.0: o crédito no fim da lista (confirmar/index.html) é obrigatório.
begin;
create temp table novo (ordem int, titulo text, descricao text, valor_centavos int, imagem text) on commit drop;
insert into novo values
  (10, 'Projeto Lua de Mel Fitness', 'Ajude os noivos a chegarem na lua de mel definidos e sem precisar esconder a barriga nas fotos.', 50000, '/fotos/presentes/lua-de-mel-fitness.webp'),
  (20, 'Créditos para a noiva pedalar', 'Porque pedalar até o casamento é fácil, difícil é manter o ritmo depois do buffet.', 20000, '/fotos/presentes/noiva-pedalar.webp'),
  (30, 'Patrocínio de futevôlei do noivo', 'Para o noivo continuar treinando suas habilidades e não passar vergonha na praia na lua de mel.', 25000, '/fotos/presentes/futevolei-noivo.webp'),
  (40, 'Personal trainer para os noivos', 'Para ninguém precisar carregar o outro no colo durante os passeios na lua de mel.', 60000, '/fotos/presentes/personal-trainer.webp'),
  (50, 'Projeto Casal Fitness (que dura só até o próximo jantar)', 'Uma contribuição para equilibrar os excessos da vida de casados.', 35000, '/fotos/presentes/casal-fitness.webp'),
  (60, 'Uma milha mais perto do paraíso', 'Ajudem os noivos a chegarem na lua de mel sem precisar vender um rim.', 400000, '/fotos/presentes/milha-paraiso.webp'),
  (65, 'Upgrade de quarto na lua de mel', 'Para a vista da janela ser o paraíso, e não o estacionamento do hotel.', 120000, '/fotos/presentes/upgrade-quarto.webp'),
  (70, 'Renovação dos passaportes dos recém-casados', 'Dois passaportes, dois novos sobrenomes e uma burocracia que ninguém pediu.', 70000, '/fotos/presentes/passaportes.webp'),
  (80, 'Taxa de alteração de documentos', 'Porque trocar o sobrenome no cartório é romântico, mas trocar todos os documentos é um teste de resistência.', 40000, '/fotos/presentes/documentos.webp'),
  (90, 'Fundo de sobrevivência cambial', 'Uma contribuição para enfrentar a conversão de moedas sem chorar.', 150000, '/fotos/presentes/fundo-cambial.webp'),
  (100, 'Cervejinha do Junior', 'Afinal, organizar um casamento também não deve ser fácil.', 8000, '/fotos/presentes/cervejinha-junior.webp'),
  (110, 'Vale-cerveja vitalício (ou até acabar o orçamento)', 'Porque a felicidade do noivo tem espuma e vem gelada.', 30000, '/fotos/presentes/vale-cerveja.webp'),
  (120, 'Uma skin no Valorant', 'No final do dia, o casamento não muda as habilidades no jogo.', 15000, '/fotos/presentes/skin-valorant.webp'),
  (130, 'Uma garrafa de vinho para Gabriela', 'Porque, depois de resolver os problemas dos outros o dia inteiro, ela também merece resolver qual vinho vai abrir.', 18000, '/fotos/presentes/vinho-gabriela.webp'),
  (140, 'Vale-taça de espumante', 'Para brindar as pequenas e grandes vitórias da vida de casados.', 10000, '/fotos/presentes/vale-espumante.webp'),
  (150, 'Créditos para a FitBike da noiva', 'Uma contribuição para ela continuar pedalando mesmo quando o destino preferido seria o sofá.', 22000, '/fotos/presentes/fitbike-noiva.webp'),
  (160, 'Fundo de emergência para as compras da noiva', 'Porque o casamento não significa que ela vai parar de fazer as comprinhas na Shein.', 45000, '/fotos/presentes/compras-noiva.webp'),
  (170, 'Novo jogo de lençol completo', 'Para os noivos sonharem com a renovação de votos.', 45000, '/fotos/presentes/jogo-lencol.webp'),
  (180, 'Novo jogo de panelas', 'Para Junior desenvolver as habilidades culinárias.', 90000, '/fotos/presentes/jogo-panelas.webp'),
  (190, 'Novo jogo de churrasco', 'Para fazer a média com os sogrões.', 35000, '/fotos/presentes/kit-churrasco.webp'),
  (200, 'Kit de cinema em casa', 'Para economizar com pipoca de shopping.', 250000, '/fotos/presentes/cinema-em-casa.webp'),
  (210, 'Seguro viagem para a lua de mel', '', 60000, '/fotos/presentes/seguro-viagem.webp'),
  (220, 'Regulador de humor para Gabi', 'Para ela não surtar até o casamento.', 15000, '/fotos/presentes/regulador-humor.webp'),
  (230, 'Kit de meditação para Junior', 'Para ele ter paciência com os surtos da noiva.', 20000, '/fotos/presentes/kit-meditacao.webp'),
  (240, 'Kit de skincare para o casal', 'Para o casal ficar ainda mais bonito.', 30000, '/fotos/presentes/kit-skincare.webp'),
  (250, 'Curso de fotografia para Junior', 'Para ele aprender a tirar fotos nas viagens.', 95000, '/fotos/presentes/curso-fotografia.webp'),
  (260, 'Vaquinha para Ivete tocar', 'Faltam só alguns milhões. Se não der, a playlist dela está garantida.', 10000, '/fotos/presentes/ivete-sangalo.webp'),
  (270, 'Vaquinha para Léo Santana tocar', 'Se a meta não bater, o noivo assume a coreografia.', 10000, '/fotos/presentes/leo-santana.webp');
update presente p set descricao = n.descricao, valor_centavos = n.valor_centavos, imagem = n.imagem, ordem = n.ordem
  from novo n where p.titulo = n.titulo;
insert into presente (titulo, descricao, valor_centavos, imagem, ordem)
  select titulo, descricao, valor_centavos, imagem, ordem from novo n
  where not exists (select 1 from presente p where p.titulo = n.titulo);
commit;
