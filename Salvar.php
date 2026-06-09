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

foreach($_POST["nome"] as $indice => $nome){

    if(trim($nome) != ""){

        $status =
        $_POST["status"][$indice];

        $turno =
        $_POST["turno"][$indice];

        $estabelecimento =
        $_POST["estabelecimento"][$indice];

        $confiabilidade =
        $_POST["confiabilidade"][$indice];

        $diasTrabalhados =
        isset($_POST["trabalhados"][$indice])
        ? implode(",", $_POST["trabalhados"][$indice])
        : "";

        $folgas =
        isset($_POST["folgas"][$indice])
        ? implode(",", $_POST["folgas"][$indice])
        : "";

        $sql = "
        INSERT INTO escala
        (
            Nome,
            Status,
            Turno,
            Estabelecimento,
            Confiabilidade,
            DiasTrabalhados,
            Folgas
        )
        VALUES
        (
            '$nome',
            '$status',
            '$turno',
            '$estabelecimento',
            '$confiabilidade',
            '$diasTrabalhados',
            '$folgas'
        )
        ";

        $conexao->query($sql);

    }

}

?>

<!DOCTYPE html>
<html lang="pt-br">

<head>

<meta charset="UTF-8">

<title>Sucesso</title>

<style>

body{
    font-family:'Segoe UI',sans-serif;
    background:#f4f6f9;
    display:flex;
    justify-content:center;
    align-items:center;
    height:100vh;
    margin:0;
}

.card{
    background:white;
    padding:40px;
    border-radius:12px;
    box-shadow:0 3px 15px rgba(0,0,0,.1);
    text-align:center;
    min-width:400px;
}

h2{
    margin-top:0;
}

a{
    display:inline-block;
    margin-top:20px;
    background:#0984e3;
    color:white;
    text-decoration:none;
    padding:12px 20px;
    border-radius:8px;
}

a:hover{
    background:#0873c4;
}

</style>

</head>

<body>

<div class="card">

<h2>✅ Registros salvos com sucesso!</h2>

<p>
Os motoboys foram cadastrados na tabela <strong>escala</strong>.
</p>

<a href="index.php">
Voltar para o cadastro
</a>

</div>

</body>

</html>