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

$id = $_GET["id"];

$resultado =
$conexao->query(
"SELECT *
 FROM escala
 WHERE id = $id"
);

$motoboy =
$resultado->fetch_assoc();

if(isset($_POST["salvar"])){

    $nome =
    $_POST["nome"];

    $status =
    $_POST["status"];

    $turno =
    $_POST["turno"];

    $estabelecimento =
    $_POST["estabelecimento"];

    $confiabilidade =
    $_POST["confiabilidade"];

    $diasTrabalhados =
    isset($_POST["dias"])
    ? implode(",",$_POST["dias"])
    : "";

    $folgas =
    isset($_POST["folgas"])
    ? implode(",",$_POST["folgas"])
    : "";

    $sql = "
    UPDATE escala
    SET
        Nome='$nome',
        Status='$status',
        Turno='$turno',
        Estabelecimento='$estabelecimento',
        Confiabilidade='$confiabilidade',
        DiasTrabalhados='$diasTrabalhados',
        Folgas='$folgas'
    WHERE id=$id
    ";

    $conexao->query($sql);

    header(
        "Location: motoboy.php?nome=$nome"
    );

    exit();

}

$dias =
[
"SEG",
"TER",
"QUA",
"QUI",
"SEX",
"SAB",
"DOM"
];

$diasMarcados =
explode(
",",
$motoboy["DiasTrabalhados"]
);

$folgasMarcadas =
explode(
",",
$motoboy["Folgas"]
);

?>

<!DOCTYPE html>
<html lang="pt-br">

<head>

<meta charset="UTF-8">

<title>Editar Motoboy</title>



<link rel="stylesheet" href="style.css">

<style>

body{
    font-family:'Segoe UI';
    background:#f4f6f9;
    padding:30px;
}

.container{
    max-width:1000px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
}

input,
select{
    width:100%;
    padding:10px;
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

.grupo{
    margin-bottom:20px;
}

.dias{
    display:flex;
    gap:10px;
    flex-wrap:wrap;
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

<h1>✏ Editar Motoboy</h1>


<form method="POST">

<label>Nome</label>

<input
type="text"
name="nome"
value="<?php echo $motoboy["Nome"]; ?>">

<label>Status</label>

<select name="status">

<option
<?php if($motoboy["Status"]=="Fixo") echo "selected"; ?>>
Fixo
</option>

<option
<?php if($motoboy["Status"]=="Free") echo "selected"; ?>>
Free
</option>

</select>

<label>Turno</label>

<select name="turno">

<option
<?php if($motoboy["Turno"]=="Manhã") echo "selected"; ?>>
Manhã
</option>

<option
<?php if($motoboy["Turno"]=="Tarde") echo "selected"; ?>>
Tarde
</option>

<option
<?php if($motoboy["Turno"]=="Noite") echo "selected"; ?>>
Noite
</option>

</select>

<label>Estabelecimento</label>

<select name="estabelecimento">

<?php

$casas =
$conexao->query(
"SELECT nome
 FROM estabelecimentos
 ORDER BY nome"
);

while(
$casa =
$casas->fetch_assoc()
){

$selected = "";

if(
$casa["nome"] ==
$motoboy["Estabelecimento"]
){
$selected = "selected";
}

echo "
<option $selected>
".$casa["nome"]."
</option>
";

}

?>

</select>

<label>Confiabilidade</label>

<select name="confiabilidade">

<?php

$confs =
[
"Excelente",
"Boa",
"Regular",
"Baixa"
];

foreach(
$confs as $conf
){

$selected = "";

if(
$conf ==
$motoboy["Confiabilidade"]
){
$selected = "selected";
}

echo "
<option $selected>
$conf
</option>
";

}

?>

</select>

<div class="grupo">

<h3>Dias Trabalhados</h3>

<div class="dias">

<?php

foreach($dias as $dia){

$checked = "";

if(
in_array(
$dia,
$diasMarcados
)
){
$checked = "checked";
}

?>

<label>

<input
type="checkbox"
name="dias[]"
value="<?php echo $dia; ?>"
<?php echo $checked; ?>>

<?php echo $dia; ?>

</label>

<?php } ?>

</div>

</div>

<div class="grupo">

<h3>Folgas</h3>

<div class="dias">

<?php

foreach($dias as $dia){

$checked = "";

if(
in_array(
$dia,
$folgasMarcadas
)
){
$checked = "checked";
}

?>

<label>

<input
type="checkbox"
name="folgas[]"
value="<?php echo $dia; ?>"
<?php echo $checked; ?>>

<?php echo $dia; ?>

</label>

<?php } ?>

</div>

</div>

<button
type="submit"
name="salvar">

💾 Salvar Alterações

</button>

</form>

</div>

</body>

</html>