<?php

$conexao = new mysqli(
    "localhost",
    "root",
    "",
    "excepcional"
);

$nomeBusca = "";

if(isset($_GET["nome"])){
    $nomeBusca = $_GET["nome"];
}

?>

<!DOCTYPE html>
<html>

<head>

<meta charset="UTF-8">

<title>Pesquisar Motoboy</title>

<link rel="stylesheet" href="style.css">

<style>

body{
    font-family:'Segoe UI';
    background:#f4f6f9;
    padding:30px;
}

.botao-editar{
    display:inline-block;
    background:#0984e3;
    color:white;
    text-decoration:none;
    padding:8px 12px;
    border-radius:6px;
    font-size:14px;
    font-weight:bold;
    margin-right:8px;
}

.botao-editar:hover{
    background:#0873c4;
}

.botao-excluir{
    display:inline-block;
    background:#e74c3c;
    color:white;
    text-decoration:none;
    padding:8px 12px;
    border-radius:6px;
    font-size:14px;
    font-weight:bold;
}

.botao-excluir:hover{
    background:#c0392b;
}

.container{
    max-width:1000px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
}

input{
    padding:10px;
    width:300px;
}

button{
    padding:10px 20px;
    background:#00b894;
    color:white;
    border:none;
    border-radius:6px;
}

.card{
    margin-top:20px;
    padding:20px;
    background:#fafafa;
    border-left:5px solid #00b894;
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

<h1>🔍 Pesquisar Motoboy</h1>

<form>

<input
type="text"
name="nome"
placeholder="Nome do motoboy"
value="<?php echo $nomeBusca; ?>">

<button>
Buscar
</button>

</form>

<?php

if($nomeBusca != ""){

$resultado =
$conexao->query(
"SELECT *
 FROM escala
 WHERE Nome LIKE '%$nomeBusca%'"
);

while(
$linha =
$resultado->fetch_assoc()
){

?>

<div class="card">

<h2>
<?php echo $linha["Nome"]; ?>
</h2>

<br>

<a
class="botao-editar"
href="editar_motoboy.php?id=<?php echo $linha["id"]; ?>">

✏ Editar

</a>
|

<a
class="botao-excluir"
href="excluir_motoboy.php?id=<?php echo $linha["id"]; ?>"
onclick="return confirm('Deseja realmente excluir este motoboy?')">

🗑 Excluir

</a>

</a>

<p>
Status:
<strong>
<?php echo $linha["Status"]; ?>
</strong>
</p>

<p>
Turno:
<strong>
<?php echo $linha["Turno"]; ?>
</strong>
</p>

<p>
Estabelecimento:
<strong>
<?php echo $linha["Estabelecimento"]; ?>
</strong>
</p>


<p>
Dias Trabalhados:
<strong>
<?php echo $linha["DiasTrabalhados"]; ?>
</strong>
</p>

<p>
Folgas:
<strong>
<?php echo $linha["Folgas"]; ?>
</strong>
</p>

</div>

<?php

}

}

?>

<br>

<a href="index.php">
← Voltar
</a>

</div>

</body>

</html>