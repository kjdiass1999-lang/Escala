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

if(isset($_POST["nome"])){

    $nome = trim($_POST["nome"]);

    if($nome != ""){

        $sql = "
        INSERT INTO estabelecimentos
        (nome)
        VALUES
        ('$nome')
        ";

        $conexao->query($sql);

    }

}

?>

<!DOCTYPE html>
<html lang="pt-br">

<head>

<meta charset="UTF-8">

<title>Cadastro de Casas</title>

<style>

body{
    font-family:'Segoe UI',sans-serif;
    background:#f4f6f9;
    padding:30px;
}

.container{
    max-width:800px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 3px 15px rgba(0,0,0,.1);
}

input{
    width:100%;
    padding:12px;
    margin-bottom:15px;
    border:1px solid #ccc;
    border-radius:6px;
    box-sizing:border-box;
}

button{
    background:#00b894;
    color:white;
    border:none;
    padding:12px 20px;
    border-radius:8px;
    cursor:pointer;
}

table{
    width:100%;
    margin-top:20px;
    border-collapse:collapse;
}

th,td{
    border-bottom:1px solid #ddd;
    padding:10px;
    text-align:left;
}

.voltar{
    display:inline-block;
    margin-top:20px;
    text-decoration:none;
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

<h1>🏠 Cadastro de Casas</h1>

<form method="POST">

<input
type="text"
name="nome"
placeholder="Nome da casa">

<button type="submit">
Salvar
</button>

</form>

<h2>Casas cadastradas</h2>

<table>

<tr>
    <th>ID</th>
    <th>Nome</th>
</tr>

<?php

$resultado =
$conexao->query(
    "SELECT * FROM estabelecimentos
     ORDER BY nome"
);

while(
    $linha =
    $resultado->fetch_assoc()
){

?>

<tr>
    <td><?php echo $linha["id"]; ?></td>
    <td><?php echo $linha["nome"]; ?></td>
</tr>

<?php } ?>

</table>

<a
class="voltar"
href="index.php">

← Voltar para Escala

</a>

</div>

</body>

</html>