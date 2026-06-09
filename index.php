<?php

$conexao = new mysqli(
    "localhost",
    "root",
    "",
    "excepcional"
);

if($conexao->connect_error){
    die("Erro de conexão.");
}

?>

<!DOCTYPE html>
<html lang="pt-br">

<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<title>Cadastro de Motoboys</title>


<style>

body{
    font-family:'Segoe UI',sans-serif;
    background:#f4f6f9;
    margin:0;
    padding:30px;
}

.menu-topo{
    background:#2d3436;
    padding:15px;
    border-radius:8px;
    margin-bottom:25px;
}

.menu-topo a{
    color:white;
    text-decoration:none;
    margin-right:20px;
    font-weight:bold;
}

.menu-topo a:hover{
    color:#00b894;
}

.voltar-menu{
    display:inline-block;
    background:#0984e3;
    color:white;
    text-decoration:none;
    padding:10px 18px;
    border-radius:8px;
    margin-bottom:20px;
    font-weight:bold;
}

.voltar-menu:hover{
    background:#0873c4;
}

.container{
    max-width:1800px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 3px 15px rgba(0,0,0,.1);
}

h1{
    margin-top:0;
}

.info{
    margin-bottom:20px;
    padding:12px;
    background:#eafaf1;
    border-left:5px solid #00b894;
    border-radius:6px;
}

.barra-topo{
    display:flex;
    align-items:center;
    gap:20px;
    margin-bottom:20px;
}

.botao-topo{
    margin-top:0;
    white-space:nowrap;
}

table{
   width:auto;
   border-collapse:collapse;
}

th{
    background:#2d3436;
    color:white;
    padding:12px;
    text-align:left;
}
td{
    padding:8px;
    border-bottom:1px solid #e0e0e0;
    vertical-align:top;
}

tr:nth-child(even){
    background:#fafafa;
}

input[type="text"],
select{
    width:100%;
    padding:8px;
    border:1px solid #dcdde1;
    border-radius:6px;
    box-sizing:border-box;
}

.botao{
    margin-top:20px;
    background:#00b894;
    color:white;
    border:none;
    padding:14px 30px;
    border-radius:8px;
    font-size:16px;
    font-weight:bold;
    cursor:pointer;
}

.botao:hover{
    background:#00a383;
}

.escala{
    min-width:340px;
}

.linha-escala{
    margin-bottom:6px;
}

.titulo-escala{
    font-size:11px;
    font-weight:bold;
    color:#636e72;
    margin-bottom:3px;
}

.chip{
    display:inline-block;
    margin:1px;
}

.chip input{
    display:none;
}

.chip span{
    display:inline-block;
    padding:4px 7px;
    border:1px solid #ccc;
    border-radius:6px;
    font-size:10px;
    cursor:pointer;
    background:white;
}

.chip.trab input:checked + span{
    background:#2ecc71;
    color:white;
    border-color:#2ecc71;
}

.chip.folga input:checked + span{
    background:#f39c12;
    color:white;
    border-color:#f39c12;
}

.botao-casa{
    display:inline-block;
    background:#6c5ce7;
    color:white;
    text-decoration:none;
    padding:12px 20px;
    border-radius:8px;
    margin-bottom:20px;
    font-weight:bold;
}

.botao-casa:hover{
    background:#5849c9;
}

</style>

</head>

<link rel="stylesheet" href="style.css">

<body>

<div class="container">

<div class="menu-topo">

<a href="menu.php">🏠 Menu</a>

<a href="index.php">👤 Motoboys</a>

<a href="cadastro_estabelecimento.php">🏠 Casas</a>

<a href="escala.php">📅 Escala</a>

<a href="escala_semanal.php">📊 Semanal</a>

<a href="motoboy.php">🔍 Pesquisa</a>

</div>

<h1> Cadastro de Motoboys</h1>

<form action="salvar.php" method="POST">

<div class="barra-topo">

<div class="info" style="margin:0; flex:1;">
Preencha até 15 motoboys e clique em <strong>Salvar Todos</strong>.
</div>

<button class="botao botao-topo" type="submit">
💾 Salvar Todos
</button>

</div>

<table>

<tr>
    <th style="width:180px;">Nome</th>
    <th style="width:90px;">Status</th>
    <th style="width:100px;">Turno</th>
    <th style="width:140px;">Estabelecimento</th>
    <th style="width:360px;">Escala Semanal</th>
    <th style="width:130px;">Confiabilidade</th>
</tr>

<?php

$dias = ["SEG","TER","QUA","QUI","SEX","SAB","DOM"];

for($i=0;$i<15;$i++):

?>

<tr>

<td style="width:180px;">
<input
type="text"
name="nome[]"
placeholder="Nome">
</td>

<td style="width:90px;">
<select name="status[]">
<option>Fixo</option>
<option>Free</option>
</select>
</td>

<td style="width:100px;">
<select name="turno[]">
<option>Manhã</option>
<option>Tarde</option>
<option>Noite</option>
</select>
</td>

<td style="width:140px;">
<select name="estabelecimento[]">

<?php

$resultado =
$conexao->query(
    "SELECT nome
     FROM estabelecimentos
     WHERE ativo = 'Sim'
     ORDER BY nome"
);

while(
    $linha =
    $resultado->fetch_assoc()
){

?>

<option>
    <?php echo $linha["nome"]; ?>
</option>

<?php } ?>

</select>

<td class="escala">

<div class="linha-escala">

<div class="titulo-escala">
TRABALHA
</div>

<?php foreach($dias as $dia): ?>

<label class="chip trab">

<input
type="checkbox"
name="trabalhados[<?php echo $i; ?>][]"
value="<?php echo $dia; ?>"
data-dia="<?php echo $dia; ?>"
data-linha="<?php echo $i; ?>"
data-tipo="trab">

<span><?php echo $dia; ?></span>

</label>

<?php endforeach; ?>

</div>

<div class="linha-escala">

<div class="titulo-escala">
FOLGA
</div>

<?php foreach($dias as $dia): ?>

<label class="chip folga">

<input
type="checkbox"
name="folgas[<?php echo $i; ?>][]"
value="<?php echo $dia; ?>"
data-dia="<?php echo $dia; ?>"
data-linha="<?php echo $i; ?>"
data-tipo="folga">

<span><?php echo $dia; ?></span>

</label>

<?php endforeach; ?>

</div>

</td>

<td style="width:120px;">
<select name="confiabilidade[]">
<option>Excelente</option>
<option>Boa</option>
<option>Regular</option>
<option>Baixa</option>
</select>
</td>

</tr>

<?php endfor; ?>

</table>

<button class="botao" type="submit">
💾 Salvar Todos
</button>

</form>

</div>

<script>

document.querySelectorAll('input[type="checkbox"]').forEach(function(check){

    check.addEventListener('change',function(){

        const dia =
            this.dataset.dia;

        const linha =
            this.dataset.linha;

        const tipo =
            this.dataset.tipo;

        const oposto =
            tipo === 'trab'
            ? 'folga'
            : 'trab';

        const outro =
        document.querySelector(
            '[data-dia="'+dia+'"][data-linha="'+linha+'"][data-tipo="'+oposto+'"]'
        );

        if(this.checked && outro.checked){
            outro.checked = false;
        }

    });

});

</script>

</body>
</html>