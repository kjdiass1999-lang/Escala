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

$diaSelecionado = "";
$estabelecimentoSelecionado = "";

if(isset($_GET["dia"])){
    $diaSelecionado = $_GET["dia"];
}

if(isset($_GET["estabelecimento"])){
    $estabelecimentoSelecionado = $_GET["estabelecimento"];
}

?>

<!DOCTYPE html>
<html lang="pt-br">

<head>

<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<title>Escala</title>

<link rel="stylesheet" href="style.css">
<style>

body{
    font-family:'Segoe UI',sans-serif;
    background:#f4f6f9;
    margin:0;
    padding:30px;
}

.container{
    max-width:1200px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 3px 15px rgba(0,0,0,.1);
}

h1{
    margin-top:0;
}

.filtros{
    display:flex;
    gap:15px;
    align-items:end;
    margin-bottom:25px;
    flex-wrap:wrap;
}

select{
    padding:10px;
    border:1px solid #dcdde1;
    border-radius:6px;
}

button{
    background:#00b894;
    color:white;
    border:none;
    padding:12px 20px;
    border-radius:8px;
    cursor:pointer;
    font-weight:bold;
}

button:hover{
    background:#00a383;
}

.tabela-escala{
    width:100%;
    border-collapse:collapse;
    margin-top:20px;
}

.tabela-escala th{
    background:#2d3436;
    color:white;
    padding:10px;
    text-align:left;
}

.tabela-escala td{
    padding:10px;
    border-bottom:1px solid #ddd;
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

.voltar{
    display:inline-block;
    margin-top:20px;
    text-decoration:none;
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

<h1>📅 Escala</h1>

<form method="GET">

<div class="filtros">

<div>

<label>Estabelecimento</label><br>

<select name="estabelecimento">

<?php

$resultado =
$conexao->query(
    "SELECT nome
     FROM estabelecimentos
     WHERE ativo='Sim'
     ORDER BY nome"
);

while($linha = $resultado->fetch_assoc()){

    $nome = $linha["nome"];

    $selected = "";

    if($nome == $estabelecimentoSelecionado){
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

</div>

<div>

<label>Dia</label><br>

<select name="dia">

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

foreach($dias as $dia){

    $selected = "";

    if($dia == $diaSelecionado){
        $selected = "selected";
    }

    echo "
    <option $selected>
        $dia
    </option>
    ";

}

?>

</select>

</div>

<div>

<button type="submit">
Buscar
</button>

</div>

</div>

</form>

<?php

if(
    $diaSelecionado != ""
    &&
    $estabelecimentoSelecionado != ""
){

    $resultado =
    $conexao->query(
        "SELECT *
         FROM escala
         WHERE Estabelecimento = '$estabelecimentoSelecionado'
         ORDER BY Nome"
    );

    $encontrou = false;

echo "

<h2>
$estabelecimentoSelecionado - $diaSelecionado
</h2>

<table class='tabela-escala'>

<tr>
    <th>Nome</th>
    <th>Status</th>
    <th>Turno</th>
    <th>Confiabilidade</th>
</tr>

";

    while(
        $linha =
        $resultado->fetch_assoc()
    ){

        if(
            strpos(
                $linha["DiasTrabalhados"],
                $diaSelecionado
            ) !== false
        ){

            $encontrou = true;

?>

<?php

$statusClasse =
strtolower($linha["Status"]);

$confiabilidadeClasse =
strtolower($linha["Confiabilidade"]);

?>

<tr>

<td>
<?php echo $linha["Nome"]; ?>
</td>

<td>
<span class="<?php echo $statusClasse; ?>">
<?php echo $linha["Status"]; ?>
</span>
</td>

<td>
<?php echo $linha["Turno"]; ?>
</td>

<td>
<span class="<?php echo $confiabilidadeClasse; ?>">
<?php echo $linha["Confiabilidade"]; ?>
</span>
</td>

</tr>

<?php
        }


    }
   

     echo "</table>";  

    

    if(!$encontrou){

        echo "
        <p>
        Nenhum motoboy encontrado.
        </p>
        ";

    }

}

?>

<a
class="voltar"
href="index.php">

← Voltar para Cadastro

</a>

</div>

</body>

</html>