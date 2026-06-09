<?php

$conexao = new mysqli(
    "localhost",
    "root",
    "",
    "excepcional"
);

$id = $_GET["id"];

$conexao->query(
    "DELETE FROM escala
     WHERE id = $id"
);

header(
    "Location: motoboy.php"
);

exit();

?>