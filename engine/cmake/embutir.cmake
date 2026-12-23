# Transforma o arquivo da rede num header com os bytes, para a rede ir dentro do executável.
# Uso: cmake -DENTRADA=rede.mnue -DSAIDA=rede_embutida.h -P embutir.cmake (o CMakeLists.txt faz o mesmo com include).
file(READ "${ENTRADA}" hex HEX)
string(REGEX REPLACE "([0-9a-f][0-9a-f])" "0x\\1," bytes "${hex}")
file(WRITE "${SAIDA}.novo" "// Gerado por cmake/embutir.cmake. Não editar.\ninline constexpr unsigned char REDE_EMBUTIDA[] = {${bytes}};\n")
configure_file("${SAIDA}.novo" "${SAIDA}" COPYONLY)   # só regrava o header se o conteúdo mudou, para não recompilar à toa
