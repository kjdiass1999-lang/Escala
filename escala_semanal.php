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

$estabelecimentoSelecionado = "";

if(isset($_GET["estabelecimento"])){
    $estabelecimentoSelecionado =
    $_GET["estabelecimento"];
}

?>

<!DOCTYPE html>
<html lang="pt-br">

<head>

<meta charset="UTF-8">

<title>Escala Semanal</title>

<link rel="stylesheet" href="style.css">

<style>

body{
    font-family:'Segoe UI',sans-serif;
    background:#f4f6f9;
    padding:30px;
}

.container{
    max-width:1400px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 3px 15px rgba(0,0,0,.1);
}

table{
    width:100%;
    border-collapse:collapse;
    margin-top:20px;
}

th{
    background:#2d3436;
    color:white;
    padding:10px;
}

td{
    padding:10px;
    border-bottom:1px solid #ddd;
    text-align:center;
}

td:first-child,
th:first-child{
    text-align:left;
}

select{
    padding:10px;
    border:1px solid #ccc;
    border-radius:6px;
}

button{
    padding:10px 20px;
    background:#00b894;
    color:white;
    border:none;
    border-radius:6px;
    cursor:pointer;
}

.fixo{
    color:#00b894;
    font-weight:bold;
}

.free{
    color:#e67e22;
    font-weight:bold;
}

.excelente{
    color:#00b894;
    font-weight:bold;
}

.boa{
    color:#27ae60;
    font-weight:bold;
}

.regular{
    color:#f39c12;
    font-weight:bold;
}

.baixa{
    color:#e74c3c;
    font-weight:bold;
}

</style>

</head>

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

<h1>📅 Escala Semanal</h1>

<form>

<select name="estabelecimento">

<?php

$resultado =
$conexao->query(
"SELECT nome
 FROM estabelecimentos
 WHERE ativo='Sim'
 ORDER BY nome"
);

while(
$linha =
$resultado->fetch_assoc()
){

$nome =
$linha["nome"];

$selected = "";

if(
$nome ==
$estabelecimentoSelecionado
){
$selected = "selected";
}

echo "
<option $selected>
$nome
</option>
";

}

?>

</select>

<button>
Buscar
</button>

</form>

<?php

if(
$estabelecimentoSelecionado != ""
){

$resultado =
$conexao->query(
"SELECT *
 FROM escala
 WHERE Estabelecimento =
 '$estabelecimentoSelecionado'
 ORDER BY Nome"
);

?>

<h2>
<?php
echo $estabelecimentoSelecionado;
?>
</h2>

<table>

<tr>

<th>Nome</th>

<th>Status</th>

<th>Conf.</th>

<th>SEG</th>
<th>TER</th>
<th>QUA</th>
<th>QUI</th>
<th>SEX</th>
<th>SAB</th>
<th>DOM</th>

</tr>

<?php

$dias = [
"SEG",
"TER",
"QUA",
"QUI",
"SEX",
"SAB",
"DOM"
];

while(
$linha =
$resultado->fetch_assoc()
){

$statusClasse =
strtolower(
$linha["Status"]
);

$confiabilidadeClasse =
strtolower(
$linha["Confiabilidade"]
);

?>

<tr>

<td>
<?php
echo $linha["Nome"];
?>
</td>

<td>

<span
class="<?php echo $statusClasse; ?>">
<?php
echo $linha["Status"];
?>
</span>

</td>

<td>

<span
class="<?php echo $confiabilidadeClasse; ?>">
<?php
echo $linha["Confiabilidade"];
?>
</span>

</td>

<?php

foreach(
$dias as $dia
){

if(
strpos(
$linha["DiasTrabalhados"],
$dia
)
!== false
){
echo "<td>✔</td>";
}
else{
echo "<td></td>";
}

}

?>

</tr>

<?php

}

?>

</table>

<?php

}

?>

<br><br>

<a href="index.php">
← Voltar
</a>

</div>

</body>

</html>